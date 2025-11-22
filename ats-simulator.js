/**
 * Traditional ATS Keyword-Based Search Simulator
 * 
 * This simulates how typical ATS systems work:
 * - Exact keyword matching
 * - Boolean logic (AND/OR)
 * - No semantic understanding
 * - Simple scoring based on keyword frequency
 */

/**
 * Simulates a traditional keyword-based ATS search
 * @param {Array} resumes - Array of resume objects with text content
 * @param {String} query - Search query (e.g., "tax law attorney")
 * @returns {Array} Ranked results based on keyword matching
 */
export function keywordBasedATS(resumes, query) {
  // Extract keywords from query (simple tokenization)
  const keywords = query
    .toLowerCase()
    .split(/\s+/)
    .filter(word => word.length > 2); // Filter out short words
  
  const results = resumes.map(resume => {
    const resumeText = resume.text.toLowerCase();
    
    // Count exact keyword matches
    let score = 0;
    const matchedKeywords = [];
    
    keywords.forEach(keyword => {
      // Count occurrences of exact keyword
      const regex = new RegExp(`\\b${keyword}\\b`, 'g');
      const matches = resumeText.match(regex);
      if (matches) {
        score += matches.length;
        matchedKeywords.push({
          keyword,
          count: matches.length
        });
      }
    });
    
    return {
      id: resume.id,
      name: resume.name,
      score,
      matchedKeywords,
      totalKeywords: keywords.length,
      matchedKeywordCount: matchedKeywords.length,
      matchPercentage: (matchedKeywords.length / keywords.length * 100).toFixed(1)
    };
  });
  
  // Sort by score (descending)
  results.sort((a, b) => b.score - a.score);
  
  return results;
}

/**
 * Enhanced ATS with boolean operators (still keyword-based)
 * @param {Array} resumes - Array of resume objects
 * @param {String} requiredKeywords - Keywords that MUST appear
 * @param {String} optionalKeywords - Keywords that boost score
 * @returns {Array} Filtered and ranked results
 */
export function advancedKeywordATS(resumes, requiredKeywords = '', optionalKeywords = '') {
  const required = requiredKeywords
    .toLowerCase()
    .split(/\s+/)
    .filter(word => word.length > 2);
  
  const optional = optionalKeywords
    .toLowerCase()
    .split(/\s+/)
    .filter(word => word.length > 2);
  
  const results = resumes
    .map(resume => {
      const resumeText = resume.text.toLowerCase();
      
      // Check if ALL required keywords are present
      const hasAllRequired = required.every(keyword => {
        const regex = new RegExp(`\\b${keyword}\\b`);
        return regex.test(resumeText);
      });
      
      if (!hasAllRequired) {
        return null; // Exclude this resume
      }
      
      // Score based on optional keywords
      let score = 0;
      const matchedOptional = [];
      
      optional.forEach(keyword => {
        const regex = new RegExp(`\\b${keyword}\\b`, 'g');
        const matches = resumeText.match(regex);
        if (matches) {
          score += matches.length;
          matchedOptional.push({
            keyword,
            count: matches.length
          });
        }
      });
      
      return {
        id: resume.id,
        name: resume.name,
        score,
        requiredMatched: required.length,
        optionalMatched: matchedOptional,
        optionalMatchCount: matchedOptional.length
      };
    })
    .filter(result => result !== null)
    .sort((a, b) => b.score - a.score);
  
  return results;
}

/**
 * Analyze why keyword-based ATS fails
 * @param {String} resumeText - The resume text
 * @param {String} query - The search query
 * @returns {Object} Analysis of limitations
 */
export function analyzeATSLimitations(resumeText, query) {
  const queryTerms = query.toLowerCase().split(/\s+/);
  const text = resumeText.toLowerCase();
  
  const analysis = {
    missedSemanticMatches: [],
    keywordStuffingVulnerable: false,
    synonymsIgnored: []
  };
  
  // Example semantic matches that would be missed
  const semanticPairs = [
    { ats: 'tax', semantic: ['taxation', 'fiscal', 'revenue', 'irs'] },
    { ats: 'attorney', semantic: ['lawyer', 'counsel', 'advocate', 'legal professional'] },
    { ats: 'teaching', semantic: ['instruction', 'education', 'pedagogy', 'lecturing'] },
    { ats: 'litigation', semantic: ['trial', 'court proceedings', 'legal disputes'] }
  ];
  
  queryTerms.forEach(term => {
    const pair = semanticPairs.find(p => p.ats === term);
    if (pair) {
      const foundSynonyms = pair.semantic.filter(syn => text.includes(syn));
      if (foundSynonyms.length > 0) {
        analysis.missedSemanticMatches.push({
          queryTerm: term,
          foundSynonyms
        });
      }
    }
  });
  
  // Check for potential keyword stuffing
  queryTerms.forEach(term => {
    const regex = new RegExp(`\\b${term}\\b`, 'g');
    const matches = text.match(regex);
    if (matches && matches.length > 5) {
      analysis.keywordStuffingVulnerable = true;
    }
  });
  
  return analysis;
}
