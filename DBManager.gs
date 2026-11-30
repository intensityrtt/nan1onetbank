/**
 * DBManager.gs
 * Database Management Namespace for Google Sheets DB.
 * Uses Sheet ID: 1eCq9WCct8hBbEiX-RuhxR-r5dhDI8IfxkMLi2VUUSCs
 */

var DBManager = (function() {
  const SPREADSHEET_ID = '1eCq9WCct8hBbEiX-RuhxR-r5dhDI8IfxkMLi2VUUSCs';
  const SHEET_NAME = 'Questions';
  const USERS_SHEET_NAME = 'Users';
  const ANALYTICS_SHEET_NAME = 'Analytics';
  const AI_HISTORY_SHEET_NAME = 'AI_History';
  
  const ANALYTICS_HEADERS = ['Timestamp', 'Username', 'Action', 'Detail'];
  const AI_HISTORY_HEADERS = ['HistoryID', 'Timestamp', 'Type', 'FileName', 'PageNumber', 'DataJSON'];
  
  const HEADERS = [
    'QuestionID',
    'Grade',
    'Subject',
    'Year',
    'QuestionNumber',
    'QuestionImage',
    'OCRText',
    'ChoiceA',
    'ChoiceB',
    'ChoiceC',
    'ChoiceD',
    'Answer',
    'Keywords',
    'Topic',
    'Subtopic',
    'LearningStandard',
    'Indicator',
    'Difficulty',
    'Bloom',
    'Embedding',
    'PDF_ID',
    'PageNumber',
    'BoundingBox',
    'DetailedSolution',
    'SolutionImage'
  ];

  const USER_HEADERS = [
    'Username',
    'Password',
    'Title',
    'FirstName',
    'LastName',
    'Position',
    'Workplace',
    'Role',
    'Status',
    'CreatedAt',
    'SchoolGroup'
  ];

  /**
   * Helper to open the spreadsheet and get/create the Questions sheet.
   */
  function getSheet() {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      let sheet = ss.getSheetByName(SHEET_NAME);
      if (!sheet) {
        sheet = ss.insertSheet(SHEET_NAME);
        sheet.appendRow(HEADERS);
        // Format headers bold and freeze top row
        sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#f3f3f3');
        sheet.setFrozenRows(1);
      } else {
        // Verify and update headers if columns were added
        const lastCol = sheet.getLastColumn() || 1;
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = HEADERS.filter(h => currentHeaders.indexOf(h) === -1);
        if (missingHeaders.length > 0) {
          const maxCols = sheet.getMaxColumns();
          const targetCols = currentHeaders.length + missingHeaders.length;
          if (targetCols > maxCols) {
            sheet.insertColumnsAfter(maxCols, targetCols - maxCols);
          }
          const newHeaderValues = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaderValues.length).setValues([newHeaderValues]);
          sheet.getRange(1, 1, 1, newHeaderValues.length).setFontWeight('bold').setBackground('#f3f3f3');
        }
      }
      return sheet;
    } catch (e) {
      console.error('Failed to open questions sheet: ' + e.toString());
      throw new Error('Database connection failed: ' + e.toString());
    }
  }

  /**
   * Helper to get/create the Users sheet and register default admin.
   */
  function getUsersSheet() {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      let sheet = ss.getSheetByName(USERS_SHEET_NAME);
      if (!sheet) {
        sheet = ss.insertSheet(USERS_SHEET_NAME);
        sheet.appendRow(USER_HEADERS);
        sheet.getRange(1, 1, 1, USER_HEADERS.length).setFontWeight('bold').setBackground('#f3f3f3');
        sheet.setFrozenRows(1);
        
        // Create first administrator account (Username: admin, Password: EDNAN1@2569)
        const adminPassHash = '1b6b685d2f2f107bf38d425c4faa0be454bb90c77072bb1c0c7c108e8fd3f625';
        const defaultAdmin = [
          'admin',
          hashPassword(adminPassHash),
          '-',
          'System',
          'Admin',
          'Administrator',
          'EDNAN1',
          'Admin',
          'Approved',
          Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd'T'HH:mm:ss.SSSXXX"),
          '-'
        ];
        sheet.appendRow(defaultAdmin);
      } else {
        // Verify and update headers if columns were added
        const lastCol = sheet.getLastColumn() || 1;
        const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const missingHeaders = USER_HEADERS.filter(h => currentHeaders.indexOf(h) === -1);
        if (missingHeaders.length > 0) {
          const maxCols = sheet.getMaxColumns();
          const targetCols = currentHeaders.length + missingHeaders.length;
          if (targetCols > maxCols) {
            sheet.insertColumnsAfter(maxCols, targetCols - maxCols);
          }
          const newHeaderValues = [...currentHeaders, ...missingHeaders];
          sheet.getRange(1, 1, 1, newHeaderValues.length).setValues([newHeaderValues]);
          sheet.getRange(1, 1, 1, newHeaderValues.length).setFontWeight('bold').setBackground('#f3f3f3');
        }
      }
      return sheet;
    } catch (e) {
      console.error('Failed to open users sheet: ' + e.toString());
      throw new Error('Database connection failed: ' + e.toString());
    }
  }

  /**
   * Maps a questions row to a question object.
   */
  function rowToObj(row) {
    const obj = {};
    HEADERS.forEach((header, idx) => {
      let val = row[idx];
      if ((header === 'Embedding' || header === 'BoundingBox') && val) {
        try {
          val = JSON.parse(val);
        } catch (e) {
          // Keep as string
        }
      }
      obj[header] = val;
    });
    return obj;
  }

  /**
   * Maps a question object to a questions row.
   */
  function objToRow(obj) {
    return HEADERS.map(header => {
      let val = obj[header];
      if (val === undefined || val === null) return '';
      if (header === 'Embedding' || header === 'BoundingBox') {
        return JSON.stringify(val);
      }
      return val;
    });
  }

  /**
   * Maps a users row to a user object.
   */
  function userRowToObj(row, headerValues) {
    const obj = {};
    const headers = headerValues || USER_HEADERS;
    headers.forEach((header, idx) => {
      let val = row[idx];
      // Convert certain fields to string explicitly to avoid type issues (e.g. numeric passwords/usernames)
      if (['Username', 'Password', 'Role', 'Status', 'Title', 'FirstName', 'LastName', 'Position', 'Workplace', 'SchoolGroup'].indexOf(header) !== -1) {
        val = val !== undefined && val !== null ? String(val).trim() : '';
      }
      obj[header] = val;
    });
    return obj;
  }

  /**
   * Helper to derive SchoolGroup from Workplace when empty
   */
  function resolveUserSchoolGroup(userObj, schoolsList) {
    if (userObj.SchoolGroup && userObj.SchoolGroup !== '-' && userObj.SchoolGroup !== '') {
      return userObj.SchoolGroup;
    }
    const wp = String(userObj.Workplace || '').trim();
    if (!wp) return '-';
    
    const matchGroup = wp.match(/กลุ่ม[^\)]+/);
    if (matchGroup) return matchGroup[0];
    
    if (schoolsList && schoolsList.length > 0) {
      const found = schoolsList.find(s => s.school && wp.indexOf(s.school) !== -1);
      if (found && found.cluster) return found.cluster;
    }
    return userObj.SchoolGroup || '-';
  }

  /**
   * Maps a user object to a users row.
   */
  function userObjToRow(obj) {
    return USER_HEADERS.map(header => {
      const val = obj[header];
      return (val === undefined || val === null) ? '' : val;
    });
  }

  /**
   * Automatically migrates older/ambiguous QuestionIDs to use unique THAI/ENG/MATH/SCI codes
   */
  function migrateQuestionIDs() {
    try {
      const sheet = getSheet();
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return;
      
      const range = sheet.getRange(2, 1, lastRow - 1, HEADERS.length);
      const values = range.getValues();
      let updated = false;
      
      const newValues = values.map(row => {
        const obj = rowToObj(row);
        
        let subjectCode = 'GEN';
        if (obj.Subject) {
          const s = obj.Subject.trim();
          if (s.indexOf('ภาษาไทย') !== -1) subjectCode = 'THAI';
          else if (s.indexOf('ภาษาอังกฤษ') !== -1) subjectCode = 'ENG';
          else if (s.indexOf('คณิตศาสตร์') !== -1) subjectCode = 'MATH';
          else if (s.indexOf('วิทยาศาสตร์') !== -1) subjectCode = 'SCI';
          else subjectCode = s.substring(0, 4).toUpperCase();
        }
        
        const year = obj.Year || 2026;
        const grade = (obj.Grade || 'G00').replace(/\s+/g, '').toUpperCase();
        const num = String(obj.QuestionNumber || '00').padStart(3, '0');
        const targetID = `Q-${year}-${subjectCode}-${grade}-${num}`;
        
        if (obj.QuestionID !== targetID) {
          obj.QuestionID = targetID;
          updated = true;
          return objToRow(obj);
        }
        return row;
      });
      
      if (updated) {
        range.setValues(newValues);
        console.log('Successfully completed QuestionID schema migration to THAI/ENG/MATH/SCI.');
      }
    } catch (e) {
      console.error('Migration failed: ' + e.toString());
    }
  }

  /* ==========================================================================
     PRIVATE HELPER FUNCTIONS
     ========================================================================== */

  /**
   * Computes SHA-256 hash of a plain text string with salt. Returns hex string with prefix sha256:salt:hash.
   */
  function hashPassword(plainText, salt) {
    try {
      salt = salt || 'EDNAN1_SALT_2569';
      const bytes = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        salt + String(plainText),
        Utilities.Charset.UTF_8
      );
      let hashStr = '';
      for (let i = 0; i < bytes.length; i++) {
        let byteVal = bytes[i];
        if (byteVal < 0) byteVal += 256;
        let byteHex = byteVal.toString(16);
        if (byteHex.length === 1) byteHex = '0' + byteHex;
        hashStr += byteHex;
      }
      return 'sha256:' + salt + ':' + hashStr;
    } catch (e) {
      console.error('hashPassword failed: ' + e.toString());
      return String(plainText);
    }
  }

  /**
   * Verifies a received client hash against stored password (supports legacy and salted formats).
   * @param {string} receivedHash - SHA-256 hex from client (without prefix)
   * @param {string} storedPassword - stored password
   */
  function verifyPasswordInternal(receivedHash, storedPassword) {
    const stored = String(storedPassword || '').trim();
    if (!stored || !receivedHash) return false;
    const cleanReceived = String(receivedHash).trim().toLowerCase();

    if (stored.startsWith('sha256:')) {
      const parts = stored.split(':');
      if (parts.length === 3) {
        // Salted format: sha256:salt:hash
        const salt = parts[1];
        const expectedFromHash = hashPassword(cleanReceived, salt);
        if (stored === expectedFromHash) return true;
        // Also check if stored was hashed from plain text
        const expectedFromPlain = hashPassword(cleanReceived, salt); // if receivedHash was plain
        if (stored === expectedFromPlain) return true;
      }
      if (parts.length === 2) {
        return parts[1].toLowerCase() === cleanReceived;
      }
    }

    // Direct comparison with raw 64-character hex hash or sha256: prefix
    if (stored.toLowerCase() === cleanReceived || stored.toLowerCase() === 'sha256:' + cleanReceived) {
      return true;
    }

    // Legacy plain text in DB Sheet: check if hashing stored plain text matches cleanReceived
    try {
      const bytes = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        stored,
        Utilities.Charset.UTF_8
      );
      let hashStr = '';
      for (let i = 0; i < bytes.length; i++) {
        let byteVal = bytes[i];
        if (byteVal < 0) byteVal += 256;
        let byteHex = byteVal.toString(16);
        if (byteHex.length === 1) byteHex = '0' + byteHex;
        hashStr += byteHex;
      }
      if (hashStr.toLowerCase() === cleanReceived) return true;
    } catch(e) {}

    return false;
  }

  /**
   * Opens or creates the Analytics sheet.
   */
  function getAnalyticsSheet() {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      let sheet = ss.getSheetByName(ANALYTICS_SHEET_NAME);
      if (!sheet) {
        sheet = ss.insertSheet(ANALYTICS_SHEET_NAME);
        sheet.appendRow(ANALYTICS_HEADERS);
        sheet.getRange(1, 1, 1, ANALYTICS_HEADERS.length).setFontWeight('bold').setBackground('#e8f5e9');
        sheet.setFrozenRows(1);
      }
      return sheet;
    } catch (e) {
      console.error('getAnalyticsSheet failed: ' + e.toString());
      throw e;
    }
  }

  /**
   * Opens or creates the AI History sheet.
   */
  function getAIHistorySheet() {
    try {
      const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
      let sheet = ss.getSheetByName(AI_HISTORY_SHEET_NAME);
      if (!sheet) {
        sheet = ss.insertSheet(AI_HISTORY_SHEET_NAME);
        sheet.appendRow(AI_HISTORY_HEADERS);
        sheet.getRange(1, 1, 1, AI_HISTORY_HEADERS.length).setFontWeight('bold').setBackground('#fff3e0');
        sheet.setFrozenRows(1);
      }
      return sheet;
    } catch (e) {
      console.error('getAIHistorySheet failed: ' + e.toString());
      throw e;
    }
  }

  return {
    /**
     * Initializes both sheets.
     */
    init: function() {
      getSheet();
      getUsersSheet();
      getAnalyticsSheet();
      getAIHistorySheet();
      migrateQuestionIDs();
    },

    /* ==========================================================================
       QUESTIONS SHEET METHODS
       ========================================================================== */

    getAllQuestions: function() {
      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return [];
        
        const lastCol = sheet.getLastColumn();
        if (lastCol <= 0) return [];
        
        const headerValues = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        
        return values.map(row => {
          const obj = {};
          headerValues.forEach((header, idx) => {
            if (!header) return;
            let val = row[idx];
            if ((header === 'Embedding' || header === 'BoundingBox') && val) {
              try {
                val = typeof val === 'string' ? JSON.parse(val) : val;
              } catch (e) {
                // keep as string
              }
            }
            obj[header] = val !== undefined && val !== null ? val : '';
          });
          return obj;
        });
      } catch (err) {
        console.error('getAllQuestions error: ' + err.toString());
        return [];
      }
    },

    getQuestionById: function(questionId) {
      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return null;
        
        const lastCol = sheet.getLastColumn();
        if (lastCol <= 0) return null;
        
        const headerValues = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        const qIdIdx = headerValues.indexOf('QuestionID');
        const searchCol = qIdIdx !== -1 ? qIdIdx + 1 : 1;
        
        const ids = sheet.getRange(2, searchCol, lastRow - 1, 1).getValues().map(r => String(r[0]).trim());
        const idx = ids.indexOf(String(questionId).trim());
        if (idx === -1) return null;
        
        const rowData = sheet.getRange(idx + 2, 1, 1, lastCol).getValues()[0];
        const obj = {};
        headerValues.forEach((header, i) => {
          if (!header) return;
          let val = rowData[i];
          if ((header === 'Embedding' || header === 'BoundingBox') && val) {
            try {
              val = typeof val === 'string' ? JSON.parse(val) : val;
            } catch (e) {}
          }
          obj[header] = val !== undefined && val !== null ? val : '';
        });
        return obj;
      } catch (err) {
        console.error('getQuestionById error: ' + err.toString());
        return null;
      }
    },

    insertQuestion: function(questionObj) {
      const lock = LockService.getScriptLock();
      try {
        lock.waitLock(20000); // 20s lock timeout for concurrency safety
      } catch (lockErr) {
        console.warn("Could not obtain lock for insertQuestion, proceeding: " + lockErr.toString());
      }

      try {
        const sheet = getSheet();
        
        if (!questionObj.QuestionID) {
          const year = questionObj.Year || Number(Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy"));
          
          let subjectCode = 'GEN';
          if (questionObj.Subject) {
            const s = questionObj.Subject.trim();
            if (s.indexOf('ภาษาไทย') !== -1) subjectCode = 'THAI';
            else if (s.indexOf('ภาษาอังกฤษ') !== -1) subjectCode = 'ENG';
            else if (s.indexOf('คณิตศาสตร์') !== -1) subjectCode = 'MATH';
            else if (s.indexOf('วิทยาศาสตร์') !== -1) subjectCode = 'SCI';
            else subjectCode = s.substring(0, 4).toUpperCase();
          }
          
          const grade = (questionObj.Grade || 'G00').replace(/\s+/g, '').toUpperCase();
          const num = String(questionObj.QuestionNumber || '00').padStart(3, '0');
          questionObj.QuestionID = `Q-${year}-${subjectCode}-${grade}-${num}`;
        }
        
        // Check if a question with this QuestionID already exists in the sheet
        const lastRow = sheet.getLastRow();
        let existingIdx = -1;
        if (lastRow > 1) {
          const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => r[0]);
          existingIdx = ids.indexOf(questionObj.QuestionID);
        }
        
        if (existingIdx !== -1) {
          // If it exists, update the existing row but preserve the existing DetailedSolution and SolutionImage!
          const rowNum = existingIdx + 2;
          const currentData = rowToObj(sheet.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0]);
          
          // Merge: take everything from the new questionObj but keep the existing solutions if they are not defined in the new object
          const mergedData = {
            ...currentData,
            ...questionObj,
            DetailedSolution: questionObj.DetailedSolution || currentData.DetailedSolution || '',
            SolutionImage: questionObj.SolutionImage || currentData.SolutionImage || ''
          };
          const newRow = objToRow(mergedData);
          sheet.getRange(rowNum, 1, 1, HEADERS.length).setValues([newRow]);
        } else {
          // If it doesn't exist, append a new row
          const row = objToRow(questionObj);
          sheet.appendRow(row);
        }
        
        return questionObj.QuestionID;
      } finally {
        try { lock.releaseLock(); } catch(e) {}
      }
    },

    updateQuestion: function(questionId, updateFields) {
      const lock = LockService.getScriptLock();
      try {
        lock.waitLock(20000);
      } catch (lockErr) {
        console.warn("Could not obtain lock for updateQuestion, proceeding: " + lockErr.toString());
      }

      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return false;
        
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => String(r[0]).trim());
        const cleanTargetId = String(questionId).trim();
        let updated = false;
        
        for (let i = 0; i < ids.length; i++) {
          if (ids[i] === cleanTargetId) {
            const rowNum = i + 2;
            const currentData = rowToObj(sheet.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0]);
            const updatedData = { ...currentData, ...updateFields };
            const newRow = objToRow(updatedData);
            sheet.getRange(rowNum, 1, 1, HEADERS.length).setValues([newRow]);
            updated = true;
          }
        }
        return updated;
      } finally {
        try { lock.releaseLock(); } catch(e) {}
      }
    },

    /**
     * Batch updates answers for multiple questions in a single sheet operation based on Subject, Grade, Year and QuestionNumber.
     */
    batchUpdateAnswers: function(criteria, answersArray) {
      const lock = LockService.getScriptLock();
      try {
        lock.waitLock(25000);
      } catch (lockErr) {
        console.warn("Could not obtain lock for batchUpdateAnswers, proceeding: " + lockErr.toString());
      }

      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return 0;
        
        const range = sheet.getRange(2, 1, lastRow - 1, HEADERS.length);
        const values = range.getValues();
        let updatedCount = 0;
        
        // Build a map for fast lookup: questionNumber -> answer
        const answerMap = {};
        answersArray.forEach(item => {
          let ans = String(item.answer).trim().toUpperCase();
          if (ans === '1') ans = 'A';
          if (ans === '2') ans = 'B';
          if (ans === '3') ans = 'C';
          if (ans === '4') ans = 'D';
          answerMap[String(item.questionNumber)] = ans;
        });

        const newValues = values.map(row => {
          const obj = rowToObj(row);
          
          // Match criteria
          const matchYear = String(obj.Year) === String(criteria.year);
          const matchSubject = obj.Subject && obj.Subject.toLowerCase() === criteria.subject.toLowerCase();
          const matchGrade = obj.Grade && obj.Grade.toLowerCase() === criteria.grade.toLowerCase();
          
          if (matchYear && matchSubject && matchGrade) {
            const qNumStr = String(obj.QuestionNumber);
            if (answerMap[qNumStr]) {
              obj.Answer = answerMap[qNumStr];
              updatedCount++;
              return objToRow(obj);
            }
          }
          return row;
        });
        
        if (updatedCount > 0) {
          range.setValues(newValues);
        }
        return updatedCount;
      } finally {
        try { lock.releaseLock(); } catch(e) {}
      }
    },

    deleteQuestion: function(questionId) {
      const lock = LockService.getScriptLock();
      try {
        lock.waitLock(20000);
      } catch (lockErr) {
        console.warn("Could not obtain lock for deleteQuestion, proceeding: " + lockErr.toString());
      }

      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return false;
        
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => String(r[0]).trim());
        const cleanTargetId = String(questionId).trim();
        let deleted = false;
        
        // ลูปจากล่างขึ้นบน ป้องกันแถวเลื่อนเวลาใช้ deleteRow
        for (let i = ids.length - 1; i >= 0; i--) {
          if (ids[i] === cleanTargetId) {
            const rowNum = i + 2;
            const currentData = rowToObj(sheet.getRange(rowNum, 1, 1, HEADERS.length).getValues()[0]);
            
            if (currentData.QuestionImage && currentData.QuestionImage !== 'undefined' && currentData.QuestionImage !== 'null') {
              try { DriveApp.getFileById(currentData.QuestionImage).setTrashed(true); } catch (e) {}
            }
            
            const hasSolution = (currentData.DetailedSolution && currentData.DetailedSolution.trim() !== '') || 
                                (currentData.SolutionImage && currentData.SolutionImage.trim() !== '' && currentData.SolutionImage !== 'undefined');
            
            if (hasSolution) {
              // Soft-delete: Mark OCRText as deleted while preserving choices, answer, detailed solution and metadata
              const softDeletedData = {
                ...currentData,
                QuestionImage: '',
                OCRText: `[ข้อสอบข้อที่ ${currentData.QuestionNumber} ถูกลบแล้ว (รักษาเฉลยรายละเอียดไว้)]`
              };
              sheet.getRange(rowNum, 1, 1, HEADERS.length).setValues([objToRow(softDeletedData)]);
            } else {
              sheet.deleteRow(rowNum);
            }
            deleted = true;
          }
        }
        
        return deleted;
      } finally {
        try { lock.releaseLock(); } catch(e) {}
      }
    },

    updateDetailedSolution: function(grade, subject, year, questionNumber, detailedText, solutionImageId) {
      const lock = LockService.getScriptLock();
      try {
        lock.waitLock(20000);
      } catch (lockErr) {
        console.warn("Could not obtain lock for updateDetailedSolution, proceeding: " + lockErr.toString());
      }

      try {
        const sheet = getSheet();
        const lastRow = sheet.getLastRow();
        
        // If there are rows, check if question already exists
        if (lastRow > 1) {
          const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
          for (let i = 0; i < values.length; i++) {
            const rowData = rowToObj(values[i]);
            if (rowData.Grade === grade && 
                rowData.Subject === subject && 
                parseInt(rowData.Year) === parseInt(year) && 
                parseInt(rowData.QuestionNumber) === parseInt(questionNumber)) {
              
              // Found! Update it.
              const rowNum = i + 2;
              const updatedData = { 
                ...rowData, 
                DetailedSolution: detailedText, 
                SolutionImage: solutionImageId 
              };
              const newRow = objToRow(updatedData);
              sheet.getRange(rowNum, 1, 1, HEADERS.length).setValues([newRow]);
              return { success: true, updated: true, questionId: rowData.QuestionID };
            }
          }
        }
        
        // If not found, create a placeholder question record
        const questionRecord = {
          Grade: grade,
          Subject: subject,
          Year: parseInt(year),
          QuestionNumber: parseInt(questionNumber),
          DetailedSolution: detailedText,
          SolutionImage: solutionImageId,
          OCRText: `(รอนำเข้าเนื้อหาข้อสอบข้อที่ ${questionNumber})`,
          Answer: 'A',
          QuestionImage: '',
          ChoiceA: '',
          ChoiceB: '',
          ChoiceC: '',
          ChoiceD: '',
          Topic: '',
          Subtopic: '',
          LearningStandard: '',
          Indicator: '',
          Difficulty: 'Medium',
          Bloom: 'Understanding',
          Embedding: [],
          PDF_ID: '',
          PageNumber: 0,
          BoundingBox: {}
        };
        
        const questionId = this.insertQuestion(questionRecord);
        return { success: true, updated: false, questionId: questionId };
      } finally {
        try { lock.releaseLock(); } catch(e) {}
      }
    },

    /* ==========================================================================
       USERS SHEET METHODS
       ========================================================================== */

    /**
     * Fetch user profile by username.
     */
    getUserByUsername: function(username) {
      const sheet = getUsersSheet();
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return null;
      
      const headerValues = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const uCol = headerValues.indexOf('Username');
      const searchCol = uCol !== -1 ? uCol + 1 : 1;
      
      const usernames = sheet.getRange(2, searchCol, lastRow - 1, 1).getValues().map(r => String(r[0]).trim().toLowerCase());
      const idx = usernames.indexOf(String(username).trim().toLowerCase());
      if (idx === -1) return null;
      
      const rowData = sheet.getRange(idx + 2, 1, 1, headerValues.length).getValues()[0];
      const userObj = userRowToObj(rowData, headerValues);
      if (!userObj.SchoolGroup || userObj.SchoolGroup === '' || userObj.SchoolGroup === '-') {
        userObj.SchoolGroup = resolveUserSchoolGroup(userObj, this.getSchools());
      }
      return userObj;
    },

    /**
     * Registers a new user. Returns true if success, false if username exists.
     */
    insertUser: function(userObj) {
      const sheet = getUsersSheet();
      
      // Check duplicate
      const existingUser = this.getUserByUsername(userObj.Username);
      if (existingUser) return false;
      
      userObj.CreatedAt = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd'T'HH:mm:ss.SSSXXX");
      const headerValues = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const row = headerValues.map(header => {
        const val = userObj[header];
        return (val === undefined || val === null) ? '' : val;
      });
      sheet.appendRow(row);
      return true;
    },

    /**
     * Updates an existing user (e.g. approving status or upgrading to admin).
     */
    updateUser: function(username, updateFields) {
      const sheet = getUsersSheet();
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return false;
      
      const headerValues = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const uCol = headerValues.indexOf('Username');
      const searchCol = uCol !== -1 ? uCol + 1 : 1;
      
      const usernames = sheet.getRange(2, searchCol, lastRow - 1, 1).getValues().map(r => String(r[0]).trim().toLowerCase());
      const idx = usernames.indexOf(String(username).trim().toLowerCase());
      if (idx === -1) return false;
      
      const rowNum = idx + 2;
      const currentData = userRowToObj(sheet.getRange(rowNum, 1, 1, headerValues.length).getValues()[0], headerValues);
      const updatedData = { ...currentData, ...updateFields };
      const newRow = headerValues.map(header => {
        const val = updatedData[header];
        return (val === undefined || val === null) ? '' : val;
      });
      
      sheet.getRange(rowNum, 1, 1, headerValues.length).setValues([newRow]);
      return true;
    },

    /**
     * Verifies a login password. Supports both hashed and legacy plain-text passwords.
     * @param {string} receivedHash - SHA-256 hex string from client
     * @param {string} storedPassword - stored password in DB
     */
    verifyPassword: function(receivedHash, storedPassword) {
      return verifyPasswordInternal(receivedHash, storedPassword);
    },

    /**
     * Migrates a user's plain-text password to hashed format.
     * Called automatically after successful legacy-password login.
     */
    migratePasswordToHash: function(username, receivedHash) {
      try {
        this.updateUser(username, { Password: 'sha256:' + receivedHash });
        console.log('Password migrated to hash for user: ' + username);
      } catch (e) {
        console.error('Password migration failed for ' + username + ': ' + e.toString());
      }
    },

    /**
     * Hashes a plain-text password using SHA-256 (for registration).
     */
    hashNewPassword: function(plainText) {
      const cleaned = String(plainText || '').trim();
      if (cleaned.length === 64 && /^[0-9a-fA-F]+$/.test(cleaned)) {
        return 'sha256:' + cleaned.toLowerCase();
      }
      return hashPassword(cleaned);
    },

    /**
     * Ensures the default admin password (1234) has been upgraded.
     * Called in doGet() on every request. Safe to call repeatedly.
     */
    ensureAdminPassword: function() {
      try {
        const sheet = getUsersSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return;
        const usernames = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => String(r[0]).trim());
        const idx = usernames.indexOf('admin');
        if (idx === -1) return;
        const rowNum = idx + 2;
        const storedPass = String(sheet.getRange(rowNum, 2, 1, 1).getValue()).trim();
        const adminClientHash = '1b6b685d2f2f107bf38d425c4faa0be454bb90c77072bb1c0c7c108e8fd3f625';
        if (storedPass === '1234' || storedPass === '' || storedPass === 'EDNAN1@2569' || !verifyPasswordInternal(adminClientHash, storedPass)) {
          sheet.getRange(rowNum, 2, 1, 1).setValue(hashPassword(adminClientHash));
          console.log('Admin default password upgraded to hashed EDNAN1@2569.');
        }
      } catch (e) {
        console.error('ensureAdminPassword failed: ' + e.toString());
      }
    },

    /**
     * Logs a user activity to the Analytics sheet.
     * @param {string} username
     * @param {string} action - e.g. 'LOGIN', 'SEARCH', 'EXPORT_PDF'
     * @param {string} detail - optional extra info
     */
    logActivity: function(username, action, detail) {
      try {
        const sheet = getAnalyticsSheet();
        const timestamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss");
        sheet.appendRow([timestamp, String(username || ''), String(action || ''), String(detail || '')]);
      } catch (e) {
        console.error('logActivity failed: ' + e.toString());
      }
    },

    /**
     * Fetches analytics log entries for the last N days.
     * @param {number} days - number of days to look back (default 7)
     * @returns {Array<Object>} list of log entries
     */
    getAnalytics: function(days) {
      try {
        const sheet = getAnalyticsSheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return [];
        const values = sheet.getRange(2, 1, lastRow - 1, ANALYTICS_HEADERS.length).getValues();
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - (days || 7));
        return values
          .map(row => ({
            Timestamp: row[0],
            Username: row[1],
            Action: row[2],
            Detail: row[3]
          }))
          .filter(entry => entry.Timestamp && new Date(entry.Timestamp) >= cutoff)
          .reverse(); // newest first
      } catch (e) {
        console.error('getAnalytics failed: ' + e.toString());
        return [];
      }
    },

    /**
     * Fetch all users in database.
     */
    getAllUsers: function() {
      const sheet = getUsersSheet();
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return [];
      
      const headerValues = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const values = sheet.getRange(2, 1, lastRow - 1, headerValues.length).getValues();
      const schools = this.getSchools();
      return values.map(row => {
        const u = userRowToObj(row, headerValues);
        u.SchoolGroup = resolveUserSchoolGroup(u, schools);
        return u;
      });
    },

    /**
     * Fetch list of schools from the "School" sheet.
     */
    getSchools: function() {
      try {
        const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
        let sheet = ss.getSheetByName('School');
        if (!sheet) {
          const sheets = ss.getSheets();
          for (let i = 0; i < sheets.length; i++) {
            if (sheets[i].getName().toLowerCase() === 'school') {
              sheet = sheets[i];
              break;
            }
          }
        }
        if (!sheet) {
          sheet = ss.insertSheet('School');
          sheet.appendRow(['SchoolGroup', 'SchoolName']);
          const defaults = [
            ['กลุ่มเมืองน่าน', 'โรงเรียนราชานุบาล'],
            ['กลุ่มเมืองน่าน', 'โรงเรียนบ้านดอน (ศรีเสริมกสิกร)'],
            ['กลุ่มเมืองน่าน', 'โรงเรียนชุมชนบ้านดู่ใต้'],
            ['กลุ่มบ้านหลวง', 'โรงเรียนชุมชนบ้านหลวง'],
            ['กลุ่มบ้านหลวง', 'โรงเรียนบ้านดอนหล่ายทุ่ง']
          ];
          sheet.getRange(2, 1, defaults.length, 2).setValues(defaults);
        }
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return [];
        const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
        return values
          .map(r => ({
            cluster: String(r[0]).trim(),
            school: String(r[1]).trim()
          }))
          .filter(item => item.cluster !== '' && item.school !== '' && item.cluster !== 'SchoolGroup');
      } catch (e) {
        console.error('getSchools failed: ' + e.toString());
        return [];
      }
    },
    /* ==========================================================================
       AI HISTORY METHODS
       ========================================================================== */

    saveAIHistory: function(type, fileName, pageNum, dataObj) {
      try {
        const sheet = getAIHistorySheet();
        const historyId = Utilities.getUuid();
        const timestamp = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd'T'HH:mm:ss.SSSXXX");
        const dataStr = JSON.stringify(dataObj);
        
        sheet.appendRow([historyId, timestamp, type, fileName, pageNum, dataStr]);
        return historyId;
      } catch (e) {
        console.error('saveAIHistory failed: ' + e.toString());
        return null;
      }
    },

    getAIHistories: function(type, limit = 20) {
      try {
        const sheet = getAIHistorySheet();
        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return [];
        
        const values = sheet.getRange(2, 1, lastRow - 1, AI_HISTORY_HEADERS.length).getValues();
        let histories = values.map(row => {
          return {
            historyId: row[0],
            timestamp: row[1],
            type: row[2],
            fileName: row[3],
            pageNumber: row[4],
            data: row[5] // Return as string to save memory during map, parse later
          };
        });
        
        if (type) {
          histories = histories.filter(h => h.type === type);
        }
        
        // Sort descending by timestamp (newest first)
        histories.reverse(); // Since appending adds to the bottom
        
        return histories.slice(0, limit).map(h => {
          try { h.data = JSON.parse(h.data); } catch(e) {}
          return h;
        });
      } catch (e) {
        console.error('getAIHistories failed: ' + e.toString());
        return [];
      }
    }
  };
})();
