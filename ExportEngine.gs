/**
 * ExportEngine.gs
 * Handles A4 PDF generation from selected question images.
 * Uses a temporary Google Document template, embeds crops, and exports as PDF.
 */

var ExportEngine = (function() {
  const FOLDER_NAME_EXPORTS = '04_Exported_Exams';
  const FONT_FAMILY = 'Sarabun';

  /**
   * Helper to get or create the exports folder.
   */
  function getExportsFolder() {
    const rootFolders = DriveApp.getFoldersByName('EDNAN1 O-NET BANK');
    let rootFolder;
    if (rootFolders.hasNext()) {
      rootFolder = rootFolders.next();
    } else {
      rootFolder = DriveApp.createFolder('EDNAN1 O-NET BANK');
    }
    
    // Get or create 04_Exported_Exams
    const folders = rootFolder.getFoldersByName(FOLDER_NAME_EXPORTS);
    if (folders.hasNext()) {
      return folders.next();
    }
    return rootFolder.createFolder(FOLDER_NAME_EXPORTS);
  }

  return {
    /**
     * Compiles selected questions into a customized exam PDF.
     * @param {Array<string>} questionIds
     * @param {Object} settings Exam settings (title, school, instructions, includeAnswerKey)
     * @returns {string} Public download URL of the generated PDF.
     */
    generateExamPDF: function(questionIds, settings) {
      if (!questionIds || questionIds.length === 0) {
        throw new Error('No questions selected for export.');
      }

      settings = settings || {};
      const examTitle = settings.title || 'แบบทดสอบ O-NET';
      const schoolName = settings.school || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1';
      const instructions = settings.instructions || 'คำชี้แจง: ให้นักเรียนเลือกคำตอบที่ถูกต้องที่สุดเพียงข้อเดียว';
      const includeKey = settings.includeAnswerKey !== false;

      // 1. Create a temporary Google Doc
      const docName = `Exam_${new Date().getTime()}`;
      const doc = DocumentApp.create(docName);
      const docId = doc.getId();
      const body = doc.getBody();

      // 2. Set Page Setup to A4 and margins (0.5 inch / 36 points)
      // A4 dimensions: 595.27 x 841.89 points
      body.setPageWidth(595.27);
      body.setPageHeight(841.89);
      body.setMarginTop(36);
      body.setMarginBottom(36);
      body.setMarginLeft(36);
      body.setMarginRight(36);
      body.setAttributes({ [DocumentApp.Attribute.FONT_FAMILY]: FONT_FAMILY });

      const maxContentWidth = 595.27 - 36 - 36; // 523.27 points

      // 3. Create Exam Header Block
      const headerTableStyle = {};
      headerTableStyle[DocumentApp.Attribute.BORDER_WIDTH] = 0;
      headerTableStyle[DocumentApp.Attribute.FONT_FAMILY] = FONT_FAMILY;
      
      const headerTable = body.appendTable([
        [schoolName, ''],
        [examTitle, 'คะแนนที่ได้: ......... / ......... คะแนน']
      ]);
      headerTable.setAttributes(headerTableStyle);
      
      // Style Header cells
      const row1 = headerTable.getRow(0);
      row1.getCell(0).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(18).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.LEFT);
      row1.getCell(1).getChild(0).asParagraph().setFontFamily(FONT_FAMILY);
      
      const row2 = headerTable.getRow(1);
      row2.getCell(0).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(16).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.LEFT);
      row2.getCell(1).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(14).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.RIGHT);

      // Student info block table
      const infoTable = body.appendTable([
        ['ชื่อ-นามสกุล: ........................................................................', 'ชั้น: ............. เลขที่: .............']
      ]);
      infoTable.setAttributes(headerTableStyle);
      infoTable.getRow(0).getCell(0).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(14);
      infoTable.getRow(0).getCell(1).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(14).setAlignment(DocumentApp.HorizontalAlignment.RIGHT);

      // Instructions block
      const instrPara = body.appendParagraph(instructions);
      instrPara.setFontFamily(FONT_FAMILY).setFontSize(13).setItalic(true).setSpacingBefore(12).setSpacingAfter(18);
      
      // Divider line
      const divider = body.appendParagraph('----------------------------------------------------------------------------------------------------------------------------------');
      divider.setFontFamily(FONT_FAMILY).setFontSize(8).setBold(false).setForegroundColor('#aaaaaa').setAlignment(DocumentApp.HorizontalAlignment.CENTER);

      // 4. Fetch Question Data and Insert Images
      const answerKey = []; // To store numbers & correct answers

      questionIds.forEach((qId, index) => {
        const question = DBManager.getQuestionById(qId);
        if (!question) return;

        answerKey.push({
          num: index + 1,
          origNum: question.QuestionNumber,
          subject: question.Subject,
          year: question.Year,
          ans: question.Answer || 'N/A',
          standard: question.LearningStandard || '',
          indicator: question.Indicator || ''
        });

        // Add spacing & question label
        const qLabel = body.appendParagraph(`ข้อที่ ${index + 1}.`);
        qLabel.setFontFamily(FONT_FAMILY).setFontSize(14).setBold(true).setSpacingBefore(12);

        // Fetch question crop image from Drive
        if (question.QuestionImage) {
          try {
            const file = DriveApp.getFileById(question.QuestionImage);
            const imageBlob = file.getBlob();
            const docImage = body.appendImage(imageBlob);

            // Scale image proportionally if it exceeds margins
            const origWidth = docImage.getWidth();
            const origHeight = docImage.getHeight();
            if (origWidth > maxContentWidth) {
              const ratio = maxContentWidth / origWidth;
              docImage.setWidth(maxContentWidth);
              docImage.setHeight(origHeight * ratio);
            }
            
            // Standard spacing after image
            docImage.getParent().asParagraph().setSpacingAfter(18);
          } catch (e) {
            console.error(`Failed to load image for question ${qId}: ${e.toString()}`);
            body.appendParagraph(`[เกิดข้อผิดพลาดในการโหลดรูปภาพสำหรับข้อสอบข้อนี้: ${qId}]`).setFontFamily(FONT_FAMILY).setFontSize(12).setForegroundColor('#ff0000');
          }
        } else {
          body.appendParagraph(`[ไม่มีไฟล์รูปภาพของข้อสอบ]`).setFontFamily(FONT_FAMILY).setFontSize(12).setForegroundColor('#ff0000');
        }
      });

      // 5. Append Answer Key Page if enabled
      if (includeKey && answerKey.length > 0) {
        body.appendPageBreak();
        const keyHeader = body.appendParagraph('เฉลยข้อสอบ (สำหรับครูผู้สอน)');
        keyHeader.setFontFamily(FONT_FAMILY).setFontSize(18).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.CENTER).setSpacingAfter(18);

        // Create a structured table for the answer key
        const tableCells = [['ข้อที่', 'ข้อสอบจริงปี/ข้อ', 'คำตอบที่ถูกต้อง', 'มาตรฐาน / ตัวชี้วัด']];
        answerKey.forEach(k => {
          tableCells.push([
            String(k.num),
            `${k.subject} ปี ${k.year} ข้อ ${k.origNum}`,
            String(k.ans),
            `${k.standard} ${k.indicator}`
          ]);
        });

        const keyTable = body.appendTable(tableCells);
        keyTable.setBorderWidth(1);
        keyTable.setBorderColor('#cccccc');
        keyTable.setAttributes({ [DocumentApp.Attribute.FONT_FAMILY]: FONT_FAMILY });

        // Style table headers
        const headerRow = keyTable.getRow(0);
        for (let i = 0; i < 4; i++) {
          headerRow.getCell(i).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(13).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
          headerRow.getCell(i).setBackgroundColor('#f3f3f3');
        }

        // Center align index and answer columns
        for (let r = 1; r < keyTable.getNumRows(); r++) {
          const row = keyTable.getRow(r);
          row.getCell(0).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(13).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
          row.getCell(1).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(13).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
          row.getCell(2).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(13).setBold(true).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
          row.getCell(3).getChild(0).asParagraph().setFontFamily(FONT_FAMILY).setFontSize(13).setAlignment(DocumentApp.HorizontalAlignment.LEFT);
        }

        // Render detailed explanations if any exist
        let hasDetailedSolutions = false;
        questionIds.forEach(qId => {
          const question = DBManager.getQuestionById(qId);
          if (question && (question.DetailedSolution || question.SolutionImage)) {
            hasDetailedSolutions = true;
          }
        });

        if (hasDetailedSolutions) {
          body.appendParagraph('').setSpacingBefore(12);
          const detailHeader = body.appendParagraph('เฉลยแบบละเอียด (Detailed Solutions)');
          detailHeader.setFontFamily(FONT_FAMILY).setFontSize(16).setBold(true).setSpacingBefore(18).setSpacingAfter(12);

          questionIds.forEach((qId, index) => {
            const question = DBManager.getQuestionById(qId);
            if (!question) return;
            if (!question.DetailedSolution && !question.SolutionImage) return;

            const solLabel = body.appendParagraph(`ข้อที่ ${index + 1}. เฉลยละเอียด:`);
            solLabel.setFontFamily(FONT_FAMILY).setFontSize(14).setBold(true).setSpacingBefore(12).setSpacingAfter(6);

            if (question.DetailedSolution) {
              const solTextPara = body.appendParagraph(question.DetailedSolution);
              solTextPara.setFontFamily(FONT_FAMILY).setFontSize(13).setSpacingAfter(12);
            }

            if (question.SolutionImage) {
              try {
                const file = DriveApp.getFileById(question.SolutionImage);
                const imageBlob = file.getBlob();
                const docImage = body.appendImage(imageBlob);

                // Scale image proportionally if it exceeds margins
                const origWidth = docImage.getWidth();
                const origHeight = docImage.getHeight();
                if (origWidth > maxContentWidth) {
                  const ratio = maxContentWidth / origWidth;
                  docImage.setWidth(maxContentWidth);
                  docImage.setHeight(origHeight * ratio);
                }
                docImage.getParent().asParagraph().setSpacingAfter(12);
              } catch (e) {
                console.error(`Failed to load solution image for question ${qId}: ${e.toString()}`);
                body.appendParagraph(`[เกิดข้อผิดพลาดในการโหลดรูปภาพเฉลยสำหรับข้อสอบข้อนี้]`).setFontFamily(FONT_FAMILY).setFontSize(12).setForegroundColor('#ff0000');
              }
            }
          });
        }
      }

      // Guarantee every text run in the document uses Sarabun before PDF export
      body.editAsText().setFontFamily(FONT_FAMILY);

      // 6. Save Google Doc & Compile to PDF
      doc.saveAndClose();

      // Get PDF blob
      const docFile = DriveApp.getFileById(docId);
      const pdfBlob = docFile.getBlob().getAs('application/pdf');
      pdfBlob.setName(`${examTitle.replace(/\s+/g, '_')}_Test.pdf`);

      // Save PDF to dedicated Export Folder
      const exportsFolder = getExportsFolder();
      const pdfFile = exportsFolder.createFile(pdfBlob);
      pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      // Clean up the temporary Google Doc from Drive
      docFile.setTrashed(true);

      return pdfFile.getUrl();
    },

    /**
     * Clears all generated PDF files from the 04_Exported_Exams folder in Drive.
     * @returns {number} Count of deleted files.
     */
    clearExportedFiles: function() {
      const exportsFolder = getExportsFolder();
      const files = exportsFolder.getFiles();
      let deletedCount = 0;
      
      while (files.hasNext()) {
        const file = files.next();
        try {
          file.setTrashed(true);
          deletedCount++;
        } catch (e) {
          console.error(`Failed to trash file ${file.getName()}: ${e.toString()}`);
        }
      }
      return deletedCount;
    }
  };
})();
