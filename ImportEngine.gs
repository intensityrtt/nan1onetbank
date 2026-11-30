/**
 * ImportEngine.gs
 * Handles PDF upload processing, page-to-image storage, layout detection,
 * question cropping management, AI metadata extraction, and embedding generation.
 */

var ImportEngine = (function() {
  const FOLDER_NAME_PDFS = '01_Source_PDFs';
  const FOLDER_NAME_PAGES = '02_Page_Images';
  const FOLDER_NAME_CROPS = '03_Cropped_Questions';
  const FOLDER_NAME_SOLUTIONS = '04_Cropped_Solutions';

  /**
   * Helper to get all Gemini API keys from Script Properties.
   */
  function getApiKeys() {
    const keysString = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '';
    if (!keysString) {
      throw new Error('Gemini API Key is not set in Script Properties. Please set GEMINI_API_KEY.');
    }
    return keysString.split(',').map(k => k.trim()).filter(k => k !== '');
  }

  /**
   * Helper to get or create a folder under a parent folder.
   */
  function getOrCreateFolder(parentFolder, folderName) {
    const folders = parentFolder.getFoldersByName(folderName);
    if (folders.hasNext()) {
      return folders.next();
    }
    return parentFolder.createFolder(folderName);
  }

  /**
   * Gets or creates the default root folder structure.
   */
  function getFolderStructure() {
    const rootFolders = DriveApp.getFoldersByName('EDNAN1 O-NET BANK');
    let rootFolder;
    if (rootFolders.hasNext()) {
      rootFolder = rootFolders.next();
    } else {
      rootFolder = DriveApp.createFolder('EDNAN1 O-NET BANK');
    }
    
    // Create subfolders
    const pdfsFolder = getOrCreateFolder(rootFolder, FOLDER_NAME_PDFS);
    const pagesFolder = getOrCreateFolder(rootFolder, FOLDER_NAME_PAGES);
    const cropsFolder = getOrCreateFolder(rootFolder, FOLDER_NAME_CROPS);
    const solutionsFolder = getOrCreateFolder(rootFolder, FOLDER_NAME_SOLUTIONS);

    return {
      root: rootFolder,
      pdfs: pdfsFolder,
      pages: pagesFolder,
      crops: cropsFolder,
      solutions: solutionsFolder
    };
  }

  /**
   * Private helper to execute a Gemini generateContent request with API key rotation, model fallbacks, and rate limit retries.
   */
  function callGeminiWithFallback(base64Image, prompt, responseSchema) {
    const apiKeys = getApiKeys();
    
    // Construct parts: multimodal if base64Image is provided, otherwise text only
    const parts = [{ text: prompt }];
    if (base64Image && typeof base64Image === 'string' && base64Image.trim().length > 0) {
      const cleanBase64 = base64Image.split(',')[1] || base64Image;
      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: cleanBase64
        }
      });
    }

    const payload = {
      contents: [
        {
          parts: parts
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.1
      }
    };

    // Priority Model Cascade (Gemini 3 Series with 2.5 fallback)
    const models = [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash'
    ];
    let lastError = null;

    // Outer loop: Try each API key
    for (let k = 0; k < apiKeys.length; k++) {
      const apiKey = apiKeys[k];
      
      // Inner loop: Try each model with this API key
      for (let m = 0; m < models.length; m++) {
        const modelName = models[m];
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
        
        const options = {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify(payload),
          muteHttpExceptions: true
        };

        let response;
        let responseCode;
        let responseBody;
        let retries = 2; // 2 retries per model/key pair to keep it fast

        while (retries >= 0) {
          try {
            response = UrlFetchApp.fetch(url, options);
            responseCode = response.getResponseCode();
            responseBody = response.getContentText();

            // Fast skip on 404 (Not Found) or 400 (Model not supported) without retrying
            if (responseCode === 404 || responseCode === 400) {
              lastError = new Error(`Gemini API model unavailable (${responseCode}) on key ${k+1} model ${modelName}: ${responseBody}`);
              console.warn(`Key ${k+1} model ${modelName} returned status ${responseCode}. Skipping to next model immediately...`);
              break;
            }

            if (responseCode === 429) {
              let retryDelaySec = 0;
              let isDailyLimit = false;
              try {
                const errJson = JSON.parse(responseBody);
                if (errJson.error && errJson.error.details) {
                  for (let d = 0; d < errJson.error.details.length; d++) {
                    const detail = errJson.error.details[d];
                    if (detail['@type'] === 'type.googleapis.com/google.rpc.RetryInfo' && detail.retryDelay) {
                      retryDelaySec = parseFloat(detail.retryDelay.replace('s', ''));
                    }
                    if (detail['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure' && detail.violations) {
                      for (let v = 0; v < detail.violations.length; v++) {
                        const violation = detail.violations[v];
                        if (violation.quotaId && (
                          violation.quotaId.toLowerCase().indexOf('perday') !== -1 ||
                          violation.quotaId.toLowerCase().indexOf('daily') !== -1
                        )) {
                          isDailyLimit = true;
                        }
                      }
                    }
                  }
                }
                // Fallback string-based check
                if (!isDailyLimit && responseBody) {
                  const lowerBody = responseBody.toLowerCase();
                  if ((lowerBody.indexOf('perday') !== -1 || lowerBody.indexOf('daily') !== -1 || lowerBody.indexOf('quota exceeded') !== -1) &&
                      lowerBody.indexOf('limit: 0') !== -1) {
                    isDailyLimit = true;
                  }
                }
              } catch (e) {
                // ignore JSON parse error
              }

              // If daily limit or retryDelay is 0/not found, it is a daily quota exhaustion
              if (isDailyLimit || retryDelaySec === 0) {
                lastError = new Error(`Gemini API 429 (Daily Quota Exceeded) on key ${k+1} model ${modelName}: ${responseBody}`);
                console.warn(`Key ${k+1} model ${modelName} daily quota exceeded. Trying next model/key...`);
                break; // break retry loop immediately to try next model/key
              }

              // Transient rate limit (RPM), sleep for the exact duration + 1s safety buffer
              if (retries === 0) {
                lastError = new Error(`Gemini API 429 (Rate Limit Exceeded) on key ${k+1} model ${modelName}: ${responseBody}`);
                console.warn(`Key ${k+1} model ${modelName} rate limited and retries exhausted.`);
                break;
              }
              const sleepMs = Math.min((retryDelaySec + 1) * 1000, 15000);
              console.warn(`Key ${k+1} model ${modelName} 429 rate limit hit. Sleeping ${sleepMs}ms before retry...`);
              Utilities.sleep(sleepMs);
              retries--;
              continue;
            }

            if (responseCode !== 200) {
              lastError = new Error(`Gemini API error (${responseCode}) on key ${k+1} model ${modelName}: ${responseBody}`);
              console.warn(`Key ${k+1} model ${modelName} returned status ${responseCode}. Trying next...`);
              break;
            }

            // Success! Parse and sanitize response JSON
            const parsedResponse = JSON.parse(responseBody);
            const textContent = parsedResponse.candidates[0].content.parts[0].text;
            
            // Clean markdown code fence if wrapped
            let cleanText = textContent.trim();
            if (cleanText.startsWith('```json')) {
              cleanText = cleanText.substring(7);
            } else if (cleanText.startsWith('```')) {
              cleanText = cleanText.substring(3);
            }
            if (cleanText.endsWith('```')) {
              cleanText = cleanText.substring(0, cleanText.length - 3);
            }
            return JSON.parse(cleanText.trim());

          } catch (e) {
            lastError = e;
            console.error(`Error processing Key ${k+1} model ${modelName}: ` + e.toString());
            break;
          }
        } // end while
      } // end inner models loop
    } // end outer keys loop

    throw new Error(`ประมวลผล Gemini AI ล้มเหลว (คีย์และโมเดลทั้งหมดเกิดข้อผิดพลาด): ${lastError ? lastError.message : 'Unknown Error'}`);
  }

  /**
   * Returns true if the question already has valid detailed solution text.
   */
  function hasValidSolutionText_(q) {
    const s = String((q && q.DetailedSolution) || '').trim();
    if (!s || s === '-') return false;
    const lower = s.toLowerCase();
    return lower !== 'undefined' && lower !== 'null';
  }

  /**
   * Returns true if the question already has a valid solution image Drive ID.
   */
  function hasValidSolutionImage_(q) {
    const id = String((q && q.SolutionImage) || '').trim();
    if (!id || id.length < 19) return false;
    const lower = id.toLowerCase();
    return lower !== 'undefined' && lower !== 'null';
  }

  /**
   * Returns true if the question has content (image or OCR text) that AI can solve.
   */
  function isSolvableQuestion_(q) {
    if (!q) return false;
    const ocr = String(q.OCRText || '').trim();
    if (ocr.indexOf('ถูกลบแล้ว') !== -1) return false;
    const imgId = String(q.QuestionImage || '').trim();
    const imgLower = imgId.toLowerCase();
    const hasImg = imgId.length >= 15 && imgLower !== 'undefined' && imgLower !== 'null';
    const hasOcr = ocr.length > 0 && ocr.indexOf('(รอนำเข้าเนื้อหาข้อสอบ') === -1;
    return hasImg || hasOcr;
  }

  /**
   * Normalizes an answer choice string (e.g., 1/ก -> A, 2/ข -> B, 3/ค -> C, 4/ง -> D).
   */
  function normalizeAnswerChoice_(ans) {
    const raw = String(ans || '').trim().toUpperCase();
    if (!raw) return '';
    if (raw === '1' || raw === 'ก') return 'A';
    if (raw === '2' || raw === 'ข') return 'B';
    if (raw === '3' || raw === 'ค') return 'C';
    if (raw === '4' || raw === 'ง') return 'D';
    return raw;
  }

  return {
    /**
     * Initializes the folder structure and returns folder metadata.
     */
    initFolders: function() {
      const folders = getFolderStructure();
      return {
        rootId: folders.root.getId(),
        pdfsId: folders.pdfs.getId(),
        pagesId: folders.pages.getId(),
        cropsId: folders.crops.getId(),
        solutionsId: folders.solutions.getId()
      };
    },

    /**
     * Saves a high-res page image to the 02_Page_Images folder.
     */
    savePageImage: function(pdfName, pageNum, base64Data) {
      const folders = getFolderStructure();
      
      // Check if page subfolder for this PDF exists to keep images organized
      const pdfSubfolderName = pdfName.replace(/\.pdf$/i, '') + '_pages';
      const subfolder = getOrCreateFolder(folders.pages, pdfSubfolderName);
      
      // Check if file already exists to prevent duplicate uploads
      const fileName = `page_${String(pageNum).padStart(3, '0')}.png`;
      const files = subfolder.getFilesByName(fileName);
      if (files.hasNext()) {
        const existingFile = files.next();
        return { fileId: existingFile.getId(), url: existingFile.getUrl() };
      }

      // Save base64 image data
      const decodedData = Utilities.base64Decode(base64Data.split(',')[1] || base64Data);
      const blob = Utilities.newBlob(decodedData, 'image/png', fileName);
      const file = subfolder.createFile(blob);
      
      // Safe sharing permission
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        console.warn("Could not set public sharing on page image: " + shareErr.toString());
      }
      
      return {
        fileId: file.getId(),
        url: file.getUrl()
      };
    },

    /**
     * Calls the Gemini API to analyze a page image and identify question layout and OCR text.
     * Uses step-by-step reasoning for maximum solution accuracy.
     */
    analyzePageLayout: function(pageImageFileId) {
      const file = DriveApp.getFileById(pageImageFileId);
      const blob = file.getBlob();
      const base64Image = Utilities.base64Encode(blob.getBytes());
      
      const prompt = `Analyze this O-NET examination page image with extreme precision.
You are a curriculum expert for the Thai Basic Education Core Curriculum (หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน) for สพป.น่าน เขต 1.

CRITICAL INSTRUCTIONS:
1. Identify all examination questions on the page.
2. For each question, find the bounding box wrapping the ENTIRE question content (including question number, question text, formulas, figures/tables/graphs, and all 4 choices).
   Coordinates MUST be normalized integers/numbers between 0 and 1000 (ymin, xmin, ymax, xmax).
3. Perform high-fidelity Thai OCR for the question body and each choice (A, B, C, D or 1, 2, 3, 4). Preserve tone marks, mathematical formulas, and scientific notations accurately.
4. Step-by-Step Reasoning to verify correct answer: Solve the question mathematically/logically, verify all 4 options, and provide the confirmed correct answer choice (A, B, C, or D).
5. Identify Topic, Subtopic, Learning Standard code (e.g. ค 1.1, ว 2.1, ท 1.1, ต 1.1), Indicator code (e.g. ม.3/1, ป.6/2), Difficulty level (Easy, Medium, Hard), and Bloom's Taxonomy category (Remembering, Understanding, Applying, Analyzing, Evaluating, Creating).
6. Format your output strictly according to the specified JSON schema.`;

      const responseSchema = {
        type: "ARRAY",
        description: "List of questions found on the page",
        items: {
          type: "OBJECT",
          properties: {
            questionNumber: { type: "INTEGER", description: "The original question number on the exam page." },
            boundingBox: {
              type: "OBJECT",
              description: "Normalized coordinates (0 to 1000) of the question's bounding rectangle.",
              properties: {
                ymin: { type: "NUMBER", description: "Top boundary (0-1000)" },
                xmin: { type: "NUMBER", description: "Left boundary (0-1000)" },
                ymax: { type: "NUMBER", description: "Bottom boundary (0-1000)" },
                xmax: { type: "NUMBER", description: "Right boundary (0-1000)" }
              },
              required: ["ymin", "xmin", "ymax", "xmax"]
            },
            ocrText: { type: "STRING", description: "Clean OCR text of the question main body." },
            choiceA: { type: "STRING", description: "Text for Choice A (or choice 1)" },
            choiceB: { type: "STRING", description: "Text for Choice B (or choice 2)" },
            choiceC: { type: "STRING", description: "Text for Choice C (or choice 3)" },
            choiceD: { type: "STRING", description: "Text for Choice D (or choice 4)" },
            answer: { type: "STRING", description: "Correct answer choice (A, B, C, or D)" },
            topic: { type: "STRING", description: "The broad topic in the Thai curriculum." },
            subtopic: { type: "STRING", description: "The detailed subtopic." },
            learningStandard: { type: "STRING", description: "Curriculum standard code (e.g. ค 1.1, ว 2.1, ท 1.1)." },
            indicator: { type: "STRING", description: "Curriculum indicator code (e.g. ม.3/1, ป.6/2)." },
            difficulty: { type: "STRING", description: "Easy, Medium, or Hard" },
            bloom: { type: "STRING", description: "Bloom's taxonomy level (e.g. Remembering, Understanding, Applying, Analyzing, Evaluating, Creating)." },
            keywords: { type: "ARRAY", items: { type: "STRING" }, description: "List of relevant keyword tags." }
          },
          required: ["questionNumber", "boundingBox", "ocrText", "choiceA", "choiceB", "choiceC", "choiceD", "answer"]
        }
      };

      return callGeminiWithFallback(base64Image, prompt, responseSchema);
    },

    /**
     * Calls the Gemini API to analyze a page image and identify detailed explanations (solutions) layout and OCR text.
     */
    analyzeSolutionLayout: function(pageImageFileId) {
      const file = DriveApp.getFileById(pageImageFileId);
      const blob = file.getBlob();
      const base64Image = Utilities.base64Encode(blob.getBytes());
      
      const prompt = `Analyze this O-NET examination detailed solution (เฉลยละเอียด) page image with high fidelity.
Identify all question solutions on the page.
For each solution:
1. Find the bounding box wrapping the entire solution content (including steps, formulas, text, diagrams, and question number).
   Coordinates MUST be normalized values between 0 and 1000 (ymin, xmin, ymax, xmax).
2. Perform high-fidelity OCR to extract the complete detailed explanation, formulas, step-by-step methods, and rationale in Thai language.
3. Identify the associated question number.
Format your output strictly according to the specified JSON schema.`;

      const responseSchema = {
        type: "ARRAY",
        description: "List of solutions found on the page",
        items: {
          type: "OBJECT",
          properties: {
            questionNumber: { type: "INTEGER", description: "The question number this solution explains." },
            boundingBox: {
              type: "OBJECT",
              description: "Normalized coordinates (0 to 1000) of the solution's bounding rectangle.",
              properties: {
                ymin: { type: "NUMBER", description: "Top boundary (0-1000)" },
                xmin: { type: "NUMBER", description: "Left boundary (0-1000)" },
                ymax: { type: "NUMBER", description: "Bottom boundary (0-1000)" },
                xmax: { type: "NUMBER", description: "Right boundary (0-1000)" }
              },
              required: ["ymin", "xmin", "ymax", "xmax"]
            },
            ocrText: { type: "STRING", description: "Clean OCR text of the detailed solution explanation." }
          },
          required: ["questionNumber", "boundingBox", "ocrText"]
        }
      };

      return callGeminiWithFallback(base64Image, prompt, responseSchema);
    },

    /**
     * Calls the Gemini API to analyze a page image and extract an answer key table.
     */
    analyzeAnswerKey: function(pageImageFileId) {
      const file = DriveApp.getFileById(pageImageFileId);
      const blob = file.getBlob();
      const base64Image = Utilities.base64Encode(blob.getBytes());
      
      const prompt = `Analyze this examination answer key or filled bubble sheet image.
CRITICAL INSTRUCTIONS TO PREVENT DATA LOSS:
1. The questions are often spread across MULTIPLE COLUMNS horizontally (e.g., Column 1 on the left, Column 2 in the middle, Column 3 on the right) and MULTIPLE SECTIONS (Top, Bottom).
2. You MUST extract EVERY SINGLE QUESTION you see on the ENTIRE page without skipping any.
3. Check the maximum question number visible (e.g. up to 20, 30, 40, 50, or 100) and ensure all numbers from 1 to the maximum are extracted.
4. For each question number, identify the marked/correct answer choice (normalize numeric 1,2,3,4 to A,B,C,D or standard text).
Format your output strictly according to the specified JSON schema as an array of objects.`;

      const responseSchema = {
        type: "ARRAY",
        description: "List of extracted answers from the answer key",
        items: {
          type: "OBJECT",
          properties: {
            questionNumber: { type: "INTEGER", description: "The question number." },
            answer: { type: "STRING", description: "The extracted answer choice (A, B, C, D, or numeric choice)." }
          },
          required: ["questionNumber", "answer"]
        }
      };

      return callGeminiWithFallback(base64Image, prompt, responseSchema);
    },

    /**
     * AI-Powered Solution & Explanation Generator: Solves a question using Gemini and generates
     * comprehensive step-by-step Thai explanation, verifies correct answer, standards, indicators, and Bloom level.
     */
    generateDetailedSolution: function(questionObj, base64Image) {
      let imgData = base64Image || null;
      if (!imgData && questionObj.QuestionImage && questionObj.QuestionImage !== 'undefined' && questionObj.QuestionImage !== 'null') {
        try {
          const file = DriveApp.getFileById(questionObj.QuestionImage);
          imgData = Utilities.base64Encode(file.getBlob().getBytes());
        } catch (e) {
          console.warn("Could not load question image for AI solution generation: " + e.toString());
        }
      }

      // Retrieve official Test Blueprint 2569 indicators list for context guidance
      let blueprintContext = "";
      try {
        if (typeof BlueprintMaster !== 'undefined') {
          const indicatorsList = BlueprintMaster.getIndicatorList(questionObj.Grade, questionObj.Subject);
          if (indicatorsList && indicatorsList.length > 0) {
            blueprintContext = `\nOFFICIAL TEST BLUEPRINT 2569 ALLOWED STANDARDS & INDICATORS FOR ${questionObj.Grade} ${questionObj.Subject}:\n` +
              indicatorsList.map(ind => `- Standard: ${ind.standard} | Indicator: ${ind.indicator} | Topic: ${ind.topic}`).join('\n') +
              `\nCRITICAL RULE: You MUST choose the learningStandard and indicator strictly from the above official Test Blueprint 2569 list. Do not invent any other code.\n`;
          }
        }
      } catch (bpErr) {
        console.warn("Could not load BlueprintMaster context: " + bpErr.toString());
      }

      const prompt = `You are a master educator and O-NET examination specialist for the Thai Basic Education Core Curriculum (หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน) for สพป.น่าน เขต 1.
Solve the following examination question with 100% precision.

Question Context:
- Subject: ${questionObj.Subject || 'คณิตศาสตร์'}
- Grade Level: ${questionObj.Grade || 'ม.3'}
- Year: ${questionObj.Year || ''}
- Question Number: ${questionObj.QuestionNumber || ''}
- Question Body: ${questionObj.OCRText || ''}
- Choice A (1): ${questionObj.ChoiceA || ''}
- Choice B (2): ${questionObj.ChoiceB || ''}
- Choice C (3): ${questionObj.ChoiceC || ''}
- Choice D (4): ${questionObj.ChoiceD || ''}
${blueprintContext}

INSTRUCTIONS:
1. Thoroughly solve the problem step-by-step from fundamental principles. If an image is provided, examine all graphs, diagrams, and math formulas carefully.
2. Provide a clear, educational, and structured step-by-step solution in Thai (วิธีคิด/วิธีทำอย่างละเอียด พร้อมสูตร คำอธิบาย และเหตุผลประกอบ).
3. State why the correct choice is correct, and briefly explain why the distractor choices are incorrect.
4. Determine the definitive correct answer (A, B, C, or D).
5. Identify the exact Learning Standard (มาตรฐาน เช่น ค 1.1, ว 2.1, ท 1.1, ต 1.1), Indicator (ตัวชี้วัด เช่น ม.3/1, ป.6/2), Topic (บทเรียน/สาระ), Difficulty (Easy, Medium, Hard), and Bloom's Taxonomy level (Remembering, Understanding, Applying, Analyzing, Evaluating, Creating) matching the official Test Blueprint 2569.
6. Format your output strictly according to the specified JSON schema.`;

      const responseSchema = {
        type: "OBJECT",
        description: "Detailed solution and educational metadata for the question",
        properties: {
          answer: { type: "STRING", description: "The single correct answer choice: A, B, C, or D" },
          detailedSolution: { type: "STRING", description: "Complete step-by-step detailed solution and explanation in clear Thai language." },
          topic: { type: "STRING", description: "Core topic or curriculum unit" },
          subtopic: { type: "STRING", description: "Specific subtopic or concept" },
          learningStandard: { type: "STRING", description: "Thai curriculum standard code matching Test Blueprint 2569 (e.g. ค 1.1, ว 2.1, ท 1.1, ต 1.1)" },
          indicator: { type: "STRING", description: "Thai curriculum indicator code matching Test Blueprint 2569 (e.g. ม.3/1, ป.6/2)" },
          difficulty: { type: "STRING", description: "Easy, Medium, or Hard" },
          bloom: { type: "STRING", description: "Bloom's taxonomy level (Remembering, Understanding, Applying, Analyzing, Evaluating, Creating)" }
        },
        required: ["answer", "detailedSolution", "topic", "learningStandard", "indicator", "difficulty", "bloom"]
      };

      return callGeminiWithFallback(imgData, prompt, responseSchema);
    },

    /**
     * AI-Powered Single Question Metadata Re-alignment:
     * Analyzes question text, choices, and solution against official Blueprint 2569 taxonomy
     * and strictly re-classifies LearningStandard, Indicator, Topic, Difficulty, and Bloom level.
     */
    realignQuestionWithBlueprint: function(questionObj, base64Image) {
      let imgData = base64Image || null;
      const combinedTextLen = (String(questionObj.OCRText || '').trim() + ' ' + String(questionObj.DetailedSolution || '').trim()).trim().length;
      if (!imgData && combinedTextLen < 40 && questionObj.QuestionImage && questionObj.QuestionImage !== 'undefined' && questionObj.QuestionImage !== 'null') {
        try {
          const file = DriveApp.getFileById(questionObj.QuestionImage);
          imgData = Utilities.base64Encode(file.getBlob().getBytes());
        } catch (e) {}
      }

      let indicatorsList = [];
      let blueprintContext = "";
      try {
        if (typeof BlueprintMaster !== 'undefined') {
          indicatorsList = BlueprintMaster.getIndicatorList(questionObj.Grade, questionObj.Subject);
          if (indicatorsList && indicatorsList.length > 0) {
            blueprintContext = `\nOFFICIAL TEST BLUEPRINT 2569 ALLOWED STANDARDS & INDICATORS FOR ${questionObj.Grade} ${questionObj.Subject}:\n` +
              indicatorsList.map(ind => `- Standard: "${ind.standard}" | Indicator: "${ind.indicator}" | Topic: "${ind.topic}" | Desc: "${ind.desc}"`).join('\n') +
              `\nCRITICAL MANDATORY INSTRUCTION: You MUST choose ONLY from the list of Standard and Indicator pairs above. Do NOT output any standard or indicator not in this list.\n`;
          }
        }
      } catch (bpErr) {
        console.warn("Could not load BlueprintMaster: " + bpErr.toString());
      }

      const prompt = `You are a Chief Assessment Specialist for the Thai Basic Education Commission (สพป.น่าน เขต 1).
Audit and re-classify this O-NET question so that its Learning Standard and Indicator strictly match the official Test Blueprint 2569.

Question Data:
- Grade: ${questionObj.Grade || ''}
- Subject: ${questionObj.Subject || ''}
- Year: ${questionObj.Year || ''}
- Question Number: ${questionObj.QuestionNumber || ''}
- Current Standard: ${questionObj.LearningStandard || 'None'}
- Current Indicator: ${questionObj.Indicator || 'None'}
- Question Text: ${questionObj.OCRText || ''}
- Choices: A: ${questionObj.ChoiceA || ''}, B: ${questionObj.ChoiceB || ''}, C: ${questionObj.ChoiceC || ''}, D: ${questionObj.ChoiceD || ''}
- Current Solution/Explanation: ${questionObj.DetailedSolution || ''}
${blueprintContext}

TASK:
1. Examine the question concepts and mathematical/scientific/linguistic content carefully.
2. Select the BEST matching Standard and Indicator strictly from the Test Blueprint 2569 list.
3. Provide the canonical Topic name, Subtopic, Bloom taxonomy level, Difficulty, and a brief reasoning in Thai for why this indicator applies.
4. Output strictly according to the specified JSON schema.`;

      const responseSchema = {
        type: "OBJECT",
        description: "Realigned Test Blueprint 2569 metadata for the question",
        properties: {
          learningStandard: { type: "STRING", description: "Strict Standard code from Blueprint 2569 list (e.g. ค 1.1, ว 2.1, ท 1.1, ต 1.1)" },
          indicator: { type: "STRING", description: "Strict Indicator code from Blueprint 2569 list (e.g. ป.6/1, ม.3/2)" },
          topic: { type: "STRING", description: "Standard Topic name" },
          subtopic: { type: "STRING", description: "Specific subtopic" },
          difficulty: { type: "STRING", description: "Easy, Medium, or Hard" },
          bloom: { type: "STRING", description: "Remembering, Understanding, Applying, Analyzing, Evaluating, or Creating" },
          alignmentReason: { type: "STRING", description: "Short explanation in Thai justifying this indicator choice" }
        },
        required: ["learningStandard", "indicator", "topic", "difficulty", "bloom"]
      };

      return callGeminiWithFallback(imgData, prompt, responseSchema);
    },

    /**
     * Batch Re-align Questions against Test Blueprint 2569.
     * Iterates through questions matching filterCriteria and updates Google Sheets rows.
     */
    batchRealignQuestions: function(filterCriteria, maxBatchSize) {
      filterCriteria = filterCriteria || {};
      maxBatchSize = Math.min(Math.max(parseInt(maxBatchSize, 10) || 5, 1), 20);
      const maxRuntimeMs = Math.min(Math.max(parseInt(filterCriteria.maxRuntimeMs, 10) || 55000, 15000), 240000);
      const skipIds = new Set(Array.isArray(filterCriteria.skipQuestionIds) ? filterCriteria.skipQuestionIds : []);

      const allQuestions = DBManager.getAllQuestions();
      if (!allQuestions || allQuestions.length === 0) {
        return {
          success: true,
          totalEligible: 0,
          totalProcessed: 0,
          updatedCount: 0,
          failedCount: 0,
          remainingEstimate: 0,
          stoppedByTimeBudget: false,
          results: [],
          message: "No questions in database."
        };
      }

      // Filter target questions
      let targetList = allQuestions.filter(q => !skipIds.has(q.QuestionID));
      if (filterCriteria.grade) {
        const cg = String(filterCriteria.grade).trim().toLowerCase();
        targetList = targetList.filter(q => String(q.Grade || '').trim().toLowerCase() === cg);
      }
      if (filterCriteria.subject) {
        const cs = String(filterCriteria.subject).trim().toLowerCase();
        targetList = targetList.filter(q => String(q.Subject || '').trim().toLowerCase() === cs);
      }
      if (filterCriteria.year) {
        targetList = targetList.filter(q => String(q.Year || '').trim() === String(filterCriteria.year).trim());
      }
      if (filterCriteria.onlyUnmatched && typeof BlueprintMaster !== 'undefined') {
        targetList = targetList.filter(q => {
          const norm = BlueprintMaster.normalizeStandardAndIndicator(q.Grade, q.Subject, q.LearningStandard, q.Indicator);
          return !norm.matched;
        });
      }

      // Limit batch size and respect runtime budget to avoid HTTP/GAS proxy timeouts
      const batchToProcess = targetList.slice(0, maxBatchSize);
      const startTime = Date.now();
      let processedCount = 0;
      let updatedCount = 0;
      let failedCount = 0;
      let stoppedByTimeBudget = false;
      const results = [];

      for (let i = 0; i < batchToProcess.length; i++) {
        if (i > 0 && (Date.now() - startTime) > maxRuntimeMs) {
          stoppedByTimeBudget = true;
          break;
        }

        const q = batchToProcess[i];
        processedCount++;
        try {
          const realigned = this.realignQuestionWithBlueprint(q);
          if (realigned && realigned.learningStandard && realigned.indicator) {
            DBManager.updateQuestion(q.QuestionID, {
              LearningStandard: realigned.learningStandard,
              Indicator: realigned.indicator,
              Topic: realigned.topic || q.Topic,
              Subtopic: realigned.subtopic || q.Subtopic,
              Difficulty: realigned.difficulty || q.Difficulty,
              Bloom: realigned.bloom || q.Bloom
            });
            updatedCount++;
            results.push({
              questionId: q.QuestionID,
              oldStd: q.LearningStandard,
              oldInd: q.Indicator,
              newStd: realigned.learningStandard,
              newInd: realigned.indicator,
              topic: realigned.topic,
              status: 'success'
            });
          } else {
            throw new Error('AI ไม่ได้ส่งรหัสมาตรฐานและตัวชี้วัดกลับมา');
          }
          // Small pause to avoid aggressive burst rate limits
          if (i < batchToProcess.length - 1) {
            Utilities.sleep(250);
          }
        } catch (itemErr) {
          failedCount++;
          console.error(`Failed to realign question ${q.QuestionID}: ` + itemErr.toString());
          results.push({
            questionId: q.QuestionID,
            status: 'error',
            error: itemErr.toString()
          });
        }
      }

      return {
        success: true,
        totalEligible: targetList.length,
        totalProcessed: processedCount,
        updatedCount: updatedCount,
        failedCount: failedCount,
        remainingEstimate: Math.max(0, targetList.length - updatedCount - failedCount),
        stoppedByTimeBudget: stoppedByTimeBudget,
        results: results
      };
    },

    /**
     * Audits all solvable questions and summarizes how many have/lack detailed solutions.
     */
    getMissingSolutionsSummary: function() {
      const allQuestions = DBManager.getAllQuestions() || [];
      const solvable = allQuestions.filter(isSolvableQuestion_);

      let withSolutionCount = 0;
      let missingCount = 0;
      let imageOnlyCount = 0;
      const groupMap = {};

      solvable.forEach(q => {
        const hasText = hasValidSolutionText_(q);
        const hasImg = hasValidSolutionImage_(q);
        const hasAny = hasText || hasImg;

        if (hasAny) {
          withSolutionCount++;
        } else {
          missingCount++;
        }
        if (!hasText && hasImg) {
          imageOnlyCount++;
        }

        const grade = String(q.Grade || '').trim() || 'ไม่ระบุ';
        const subject = String(q.Subject || '').trim() || 'ไม่ระบุ';
        const key = `${grade}||${subject}`;
        if (!groupMap[key]) {
          groupMap[key] = {
            grade: grade,
            subject: subject,
            total: 0,
            withSolution: 0,
            missing: 0,
            imageOnly: 0
          };
        }
        groupMap[key].total++;
        if (hasAny) groupMap[key].withSolution++;
        else groupMap[key].missing++;
        if (!hasText && hasImg) groupMap[key].imageOnly++;
      });

      const breakdown = Object.values(groupMap).sort((a, b) => {
        const gCmp = a.grade.localeCompare(b.grade, 'th');
        if (gCmp !== 0) return gCmp;
        return a.subject.localeCompare(b.subject, 'th');
      });

      const totalQuestions = solvable.length;
      const completionPercentage = totalQuestions > 0 ? Math.round((withSolutionCount / totalQuestions) * 100) : 0;

      return {
        success: true,
        summary: {
          totalQuestions: totalQuestions,
          withSolutionCount: withSolutionCount,
          missingCount: missingCount,
          imageOnlyCount: imageOnlyCount,
          completionPercentage: completionPercentage,
          breakdown: breakdown
        }
      };
    },

    /**
     * Batch-generates detailed Thai solutions for questions missing them using Gemini AI.
     * Supports verifying/updating answers and respects a 4-minute GAS runtime budget.
     */
    batchGenerateMissingSolutions: function(filterCriteria, maxBatchSize) {
      filterCriteria = filterCriteria || {};
      maxBatchSize = Math.min(Math.max(parseInt(maxBatchSize, 10) || 10, 1), 25);

      const updateAnswer = filterCriteria.updateAnswer !== false;
      const includeImageOnlySolutions = Boolean(filterCriteria.includeImageOnlySolutions);
      const skipIds = new Set(Array.isArray(filterCriteria.skipQuestionIds) ? filterCriteria.skipQuestionIds : []);

      const allQuestions = DBManager.getAllQuestions() || [];
      let targetList = allQuestions.filter(q => {
        if (!isSolvableQuestion_(q)) return false;
        if (skipIds.has(q.QuestionID)) return false;
        if (hasValidSolutionText_(q)) return false;
        if (!includeImageOnlySolutions && hasValidSolutionImage_(q)) return false;
        return true;
      });

      if (filterCriteria.grade) {
        const cg = String(filterCriteria.grade).trim().toLowerCase();
        targetList = targetList.filter(q => String(q.Grade || '').trim().toLowerCase() === cg);
      }
      if (filterCriteria.subject) {
        const cs = String(filterCriteria.subject).trim().toLowerCase();
        targetList = targetList.filter(q => String(q.Subject || '').trim().toLowerCase() === cs);
      }
      if (filterCriteria.year) {
        const cy = String(filterCriteria.year).trim();
        targetList = targetList.filter(q => String(q.Year || '').trim() === cy);
      }

      const batchToProcess = targetList.slice(0, maxBatchSize);
      const startTime = Date.now();
      const MAX_RUNTIME_MS = Math.min(Math.max(parseInt(filterCriteria.maxRuntimeMs, 10) || 55000, 15000), 240000);

      let processedCount = 0;
      let updatedCount = 0;
      let failedCount = 0;
      let stoppedByTimeBudget = false;
      const results = [];

      for (let i = 0; i < batchToProcess.length; i++) {
        if (i > 0 && (Date.now() - startTime) > MAX_RUNTIME_MS) {
          stoppedByTimeBudget = true;
          break;
        }

        const q = batchToProcess[i];
        processedCount++;

        try {
          const aiRes = this.generateDetailedSolution(q);
          const detailedText = aiRes && aiRes.detailedSolution ? String(aiRes.detailedSolution).trim() : '';

          if (!detailedText) {
            throw new Error('AI ไม่ได้ส่งข้อความเฉลยละเอียดกลับมา');
          }

          const updateFields = {
            DetailedSolution: detailedText
          };

          const aiAns = normalizeAnswerChoice_(aiRes.answer);
          const oldAns = normalizeAnswerChoice_(q.Answer);
          if (aiAns && (updateAnswer || !oldAns)) {
            updateFields.Answer = aiAns;
          }

          if (!String(q.Topic || '').trim() && aiRes.topic) updateFields.Topic = aiRes.topic;
          if (!String(q.Subtopic || '').trim() && aiRes.subtopic) updateFields.Subtopic = aiRes.subtopic;
          if (!String(q.LearningStandard || '').trim() && aiRes.learningStandard) updateFields.LearningStandard = aiRes.learningStandard;
          if (!String(q.Indicator || '').trim() && aiRes.indicator) updateFields.Indicator = aiRes.indicator;
          if (!String(q.Difficulty || '').trim() && aiRes.difficulty) updateFields.Difficulty = aiRes.difficulty;
          if (!String(q.Bloom || '').trim() && aiRes.bloom) updateFields.Bloom = aiRes.bloom;

          const dbUpdated = DBManager.updateQuestion(q.QuestionID, updateFields);
          if (!dbUpdated) {
            throw new Error('ไม่สามารถบันทึกข้อมูลลงชีต Questions ได้');
          }

          updatedCount++;
          const finalAns = updateFields.Answer || oldAns || '-';
          results.push({
            questionId: q.QuestionID,
            grade: q.Grade || '',
            subject: q.Subject || '',
            year: q.Year || '',
            questionNumber: q.QuestionNumber || '',
            oldAnswer: oldAns || '-',
            newAnswer: finalAns,
            answerChanged: Boolean(updateFields.Answer && oldAns && oldAns !== updateFields.Answer),
            preview: detailedText.substring(0, 120),
            status: 'success'
          });
        } catch (itemErr) {
          failedCount++;
          console.error(`Failed to generate solution for ${q.QuestionID}: ` + itemErr.toString());
          results.push({
            questionId: q.QuestionID,
            grade: q.Grade || '',
            subject: q.Subject || '',
            year: q.Year || '',
            questionNumber: q.QuestionNumber || '',
            status: 'error',
            error: itemErr.toString()
          });
        }

        if (i < batchToProcess.length - 1) {
          Utilities.sleep(800);
        }
      }

      return {
        success: true,
        totalEligibleBefore: targetList.length,
        totalProcessed: processedCount,
        updatedCount: updatedCount,
        failedCount: failedCount,
        remainingEstimate: Math.max(0, targetList.length - updatedCount),
        stoppedByTimeBudget: stoppedByTimeBudget,
        results: results
      };
    },

    /**
     * Generates a 768-dimensional text embedding vector using gemini-embedding-001.
     */
    generateEmbedding: function(text) {
      const apiKeys = getApiKeys();
      const payload = {
        model: "models/gemini-embedding-001",
        content: {
          parts: [{ text: text }]
        },
        outputDimensionality: 768
      };

      const options = {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      };

      let lastError = null;

      // Loop through API Keys
      for (let k = 0; k < apiKeys.length; k++) {
        const apiKey = apiKeys[k];
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`;
        
        let response;
        let responseCode;
        let responseBody;
        let retries = 2;

        while (retries >= 0) {
          try {
            response = UrlFetchApp.fetch(url, options);
            responseCode = response.getResponseCode();
            responseBody = response.getContentText();

             if (responseCode === 429) {
              let retryDelaySec = 0;
              let isDailyLimit = false;
              try {
                const errJson = JSON.parse(responseBody);
                if (errJson.error && errJson.error.details) {
                  for (let d = 0; d < errJson.error.details.length; d++) {
                    const detail = errJson.error.details[d];
                    if (detail['@type'] === 'type.googleapis.com/google.rpc.RetryInfo' && detail.retryDelay) {
                      retryDelaySec = parseFloat(detail.retryDelay.replace('s', ''));
                    }
                    if (detail['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure' && detail.violations) {
                      for (let v = 0; v < detail.violations.length; v++) {
                        const violation = detail.violations[v];
                        if (violation.quotaId && (
                          violation.quotaId.toLowerCase().indexOf('perday') !== -1 ||
                          violation.quotaId.toLowerCase().indexOf('daily') !== -1
                        )) {
                          isDailyLimit = true;
                        }
                      }
                    }
                  }
                }
                // Fallback string-based check if json format differed slightly or parsing had issues
                if (!isDailyLimit && responseBody) {
                  const lowerBody = responseBody.toLowerCase();
                  if ((lowerBody.indexOf('perday') !== -1 || lowerBody.indexOf('daily') !== -1 || lowerBody.indexOf('quota exceeded') !== -1) &&
                      lowerBody.indexOf('limit: 0') !== -1) {
                    isDailyLimit = true;
                  }
                }
              } catch (e) {
                // ignore JSON parse error
              }

              // If daily limit or retryDelay is 0/not found, it is a daily quota exhaustion
              if (isDailyLimit || retryDelaySec === 0) {
                lastError = new Error(`Gemini Embedding API 429 (Daily Quota Exceeded) on key ${k+1}: ${responseBody}`);
                console.warn(`Key ${k+1} daily embedding quota exceeded. Trying next key...`);
                break; // Try next key immediately
              }

              // It is a transient rate limit (RPM), sleep for the exact duration + 1s safety buffer
              if (retries === 0) {
                lastError = new Error(`Gemini Embedding API 429 (Rate Limit Exceeded) on key ${k+1}: ${responseBody}`);
                console.warn(`Embedding API 429 for Key ${k+1} and retries exhausted.`);
                break; // Try next key
              }
              const sleepMs = Math.min((retryDelaySec + 1) * 1000, 15000);
              console.warn(`Gemini Embedding API 429 hit for Key ${k+1}. Sleeping ${sleepMs}ms...`);
              Utilities.sleep(sleepMs);
              retries--;
              continue;
            }

            if (responseCode !== 200) {
              lastError = new Error(`Gemini Embedding API error (${responseCode}) on key ${k+1}: ${responseBody}`);
              console.warn(`Embedding API returned status ${responseCode} for Key ${k+1}.`);
              break; // Try next key
            }

            const json = JSON.parse(responseBody);
            return json.embedding.values;

          } catch (e) {
            lastError = e;
            console.error(`Error processing embedding with key ${k+1}: ` + e.toString());
            break; // Try next key
          }
        }
      }

      throw new Error(`สร้าง Embedding ล้มเหลว (คีย์ทั้งหมดเกิดข้อผิดพลาด): ${lastError ? lastError.message : 'Unknown Error'}`);
    },

    /**
     * Saves a cropped question image to the 03_Cropped_Questions folder.
     */
    saveCroppedQuestion: function(pdfId, pageNum, qNum, base64CropData) {
      const folders = getFolderStructure();
      const fileName = `crop_${pdfId}_p${pageNum}_q${qNum}.png`;
      
      // Decoded data and blob creation
      const decodedData = Utilities.base64Decode(base64CropData.split(',')[1] || base64CropData);
      const blob = Utilities.newBlob(decodedData, 'image/png', fileName);
      
      // Delete existing crop with same name to prevent clutter
      const files = folders.crops.getFilesByName(fileName);
      while (files.hasNext()) {
        files.next().setTrashed(true);
      }
      
      const file = folders.crops.createFile(blob);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {
        console.warn("Could not set public sharing on crop: " + e.toString());
      }
      
      return file.getId();
    },

    /**
     * Saves a cropped solution image to the 04_Cropped_Solutions folder.
     */
    saveCroppedSolution: function(pdfId, pageNum, qNum, base64CropData) {
      const folders = getFolderStructure();
      const fileName = `sol_${pdfId}_p${pageNum}_q${qNum}.png`;
      
      const decodedData = Utilities.base64Decode(base64CropData.split(',')[1] || base64CropData);
      const blob = Utilities.newBlob(decodedData, 'image/png', fileName);
      
      // Delete existing crop to prevent clutter
      const files = folders.solutions.getFilesByName(fileName);
      while (files.hasNext()) {
        files.next().setTrashed(true);
      }
      
      const file = folders.solutions.createFile(blob);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {
        console.warn("Could not set public sharing on solution crop: " + e.toString());
      }
      
      return file.getId();
    }
  };
})();
