/**
 * SearchEngine.gs
 * Handles structural filters, keyword search, and semantic vector similarity search.
 */

var SearchEngine = (function() {
  
  /**
   * Helper to calculate dot product between two arrays.
   * Since Gemini embeddings are unit vectors, dot product equals cosine similarity.
   */
  function cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
    let dotProduct = 0;
    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
    }
    return dotProduct;
  }

  return {
    /**
     * Search questions using filters, keywords, and semantic query.
     * @param {Object} criteria Search settings:
     *   - query: {string} Natural language query
     *   - grade: {string} Filter by Grade
     *   - subject: {string} Filter by Subject
     *   - year: {string|number} Filter by Year
     *   - topic: {string} Filter by Topic
     *   - standard: {string} Filter by LearningStandard
     *   - indicator: {string} Filter by Indicator
     * @returns {Array<Object>} List of matched questions with score.
     */
    search: function(criteria) {
      criteria = criteria || {};
      let questions = DBManager.getAllQuestions();
      if (questions.length === 0) return [];

      // Apply metadata hard filters first with lenient matching
      if (criteria.grade) {
        const cg = criteria.grade.toLowerCase().trim();
        questions = questions.filter(q => {
          if (!q.Grade) return false;
          const qg = String(q.Grade).toLowerCase().trim();
          return qg === cg || cg.includes(qg) || qg.includes(cg);
        });
      }
      if (criteria.subject) {
        const cs = criteria.subject.toLowerCase().trim();
        questions = questions.filter(q => {
          if (!q.Subject) return false;
          const qs = String(q.Subject).toLowerCase().trim();
          return qs === cs || cs.includes(qs) || qs.includes(cs);
        });
      }
      if (criteria.year) {
        questions = questions.filter(q => String(q.Year) === String(criteria.year));
      }
      if (criteria.topic) {
        questions = questions.filter(q => q.Topic && q.Topic.toLowerCase().includes(criteria.topic.toLowerCase()));
      }
      if (criteria.standard) {
        const stdClean = criteria.standard.toLowerCase().replace(/\s+/g, '');
        questions = questions.filter(q => {
          if (!q.LearningStandard) return false;
          const qStd = String(q.LearningStandard).toLowerCase().replace(/\s+/g, '');
          return qStd === stdClean || qStd.includes(stdClean) || stdClean.includes(qStd);
        });
      }
      if (criteria.indicator) {
        const indClean = criteria.indicator.toLowerCase().replace(/\s+/g, '');
        questions = questions.filter(q => {
          const qInd = String(q.Indicator || '').toLowerCase().replace(/\s+/g, '');
          const qSol = String(q.DetailedSolution || '').toLowerCase().replace(/\s+/g, '');
          return qInd === indClean || qInd.includes(indClean) || indClean.includes(qInd) || qSol.includes(indClean);
        });
      }
      if (criteria.blueprintIndicator) {
        const bpClean = criteria.blueprintIndicator.toLowerCase().replace(/\s+/g, '');
        questions = questions.filter(q => {
          const qInd = String(q.Indicator || '').toLowerCase().replace(/\s+/g, '');
          const qStd = String(q.LearningStandard || '').toLowerCase().replace(/\s+/g, '');
          const combined = (qStd + qInd).replace(/\s+/g, '');
          return qInd === bpClean || combined.includes(bpClean) || bpClean.includes(qInd);
        });
      }
      if (criteria.itemType) {
        const it = criteria.itemType.toLowerCase().trim();
        questions = questions.filter(q => {
          const sol = String(q.DetailedSolution || '').toLowerCase();
          const qNum = Number(q.QuestionNumber) || 0;
          const subj = String(q.Subject || '');
          const grade = String(q.Grade || '');
          
          if (it === 'gridnumeric' || it === 'ระบายตัวเลข') {
            return sol.includes('ระบายตัวเลข') || sol.includes('grid-in') || (subj === 'คณิตศาสตร์' && qNum >= 12);
          }
          if (it === 'subjective' || it === 'อัตนัย' || it === 'เขียนตอบ') {
            return sol.includes('อัตนัย') || sol.includes('เขียนตอบ') || (subj === 'ภาษาไทย' && (qNum === 22 || qNum === 30));
          }
          if (it === 'complex' || it === 'เลือกตอบเชิงซ้อน') {
            return sol.includes('เชิงซ้อน') || sol.includes('เลือกตอบเชิงซ้อน') || (subj === 'วิทยาศาสตร์' && (qNum >= 19));
          }
          if (it === 'ordering' || it === 'เรียงลำดับ') {
            return sol.includes('เรียงลำดับ') || (subj === 'ภาษาไทย' && qNum === 21);
          }
          if (it === 'mcq4' || it === 'ปรนัย') {
            return (!sol.includes('อัตนัย') && !sol.includes('ระบายตัวเลข') && !sol.includes('เชิงซ้อน'));
          }
          return true;
        });
      }

      // If natural language query is provided, compute semantic similarity
      if (criteria.query && criteria.query.trim().length > 0) {
        try {
          const queryEmbedding = ImportEngine.generateEmbedding(criteria.query);
          
          questions.forEach(q => {
            if (q.Embedding && Array.isArray(q.Embedding) && q.Embedding.length > 0) {
              q.score = cosineSimilarity(queryEmbedding, q.Embedding);
            } else {
              q.score = 0; // fallback if no embedding exists
            }
          });

          // Filter out items with very low similarity or no embedding to ensure relevance
          questions = questions.filter(q => q.score > 0.25);

          // Sort by similarity score descending
          questions.sort((a, b) => b.score - a.score);
        } catch (e) {
          console.error("Semantic search failed, falling back to keyword search: " + e.toString());
          // Improved Fallback to keyword matching in OCR text, keywords, and detailed solutions/indicators
          const rawQuery = criteria.query.toLowerCase().trim();
          // Tokenize by space for multiple keywords support (e.g. 'สมการ ม.3')
          const keywords = rawQuery.split(/\s+/).filter(k => k.length > 0);
          
          questions.forEach(q => {
            let score = 0;
            const ocr = String(q.OCRText || '').toLowerCase();
            const keys = String(q.Keywords || '').toLowerCase();
            const topic = String(q.Topic || '').toLowerCase();
            const ind = String(q.Indicator || '').toLowerCase();
            const sol = String(q.DetailedSolution || '').toLowerCase();
            const std = String(q.LearningStandard || '').toLowerCase();
            
            // Check full exact match first (highest score)
            if (ocr.includes(rawQuery)) score += 10;
            if (topic.includes(rawQuery)) score += 8;
            if (ind.includes(rawQuery) || std.includes(rawQuery)) score += 8;
            if (keys.includes(rawQuery)) score += 8;
            
            // Check individual keywords
            keywords.forEach(keyword => {
              if (ocr.includes(keyword)) score += 2;
              if (keys.includes(keyword)) score += 3;
              if (topic.includes(keyword)) score += 3;
              if (ind.includes(keyword)) score += 4;
              if (std.includes(keyword)) score += 4;
              if (sol.includes(keyword)) score += 1;
            });
            q.score = score;
          });
          
          questions = questions.filter(q => q.score > 0);
          questions.sort((a, b) => b.score - a.score);
        }
      } else {
        // If no NL query is provided, just assign default score and order by year/number
        questions.forEach(q => q.score = 1.0);
        questions.sort((a, b) => {
          if (a.Year !== b.Year) return b.Year - a.Year;
          return a.QuestionNumber - b.QuestionNumber;
        });
      }

      // Return top 100 matches to prevent UI overloading
      return questions.slice(0, 100);
    },

    /**
     * Fetch lists of all unique options for the search UI filters.
     */
    getFilterOptions: function() {
      const questions = DBManager.getAllQuestions();
      const grades = new Set();
      const subjects = new Set();
      const years = new Set();
      const topics = new Set();
      const standards = new Set();
      const indicators = new Set();

      questions.forEach(q => {
        if (q.Grade) grades.add(q.Grade);
        if (q.Subject) subjects.add(q.Subject);
        if (q.Year) years.add(q.Year);
        if (q.Topic) topics.add(q.Topic);
        if (q.LearningStandard) standards.add(q.LearningStandard);
        if (q.Indicator) indicators.add(q.Indicator);
      });

      return {
        grades: Array.from(grades).sort(),
        subjects: Array.from(subjects).sort(),
        years: Array.from(years).sort((a, b) => b - a),
        topics: Array.from(topics).sort(),
        standards: Array.from(standards).sort(),
        indicators: Array.from(indicators).sort()
      };
    }
  };
})();
