/**
 * LAW 755 Title IX Law - Course-Specific Demo
 * This demonstrates finding the best adjunct professor for a specific course
 */

// Course details
export const COURSE_INFO = {
  code: "LAW 755",
  title: "Title IX Law",
  credits: 3,
  description: "Examination of the creation, scope, and enforcement of Title IX; analysis of the obligation of schools and other agents to prevent, respond to, and resolve cases of sexual misconduct; and identification of types of discrimination covered under Title IX.",
  prerequisites: "Graduate classification"
};

// Traditional ATS would use these exact keywords
export const ATS_KEYWORDS = [
  // Primary keywords (most important)
  'Title IX',
  'Title 9',
  'sexual misconduct',
  'sexual harassment',
  'gender discrimination',
  'sex discrimination',
  
  // Secondary keywords
  'education law',
  'civil rights',
  'discrimination',
  'compliance',
  'higher education',
  'federal law',
  'enforcement',
  
  // Related legal terms
  'Clery Act',
  'VAWA',
  'Campus SaVE Act',
  'Dear Colleague Letter',
  'investigation',
  'adjudication',
  
  // Professional experience
  'taught',
  'teaching',
  'professor',
  'instructor',
  'lecturer',
  'course',
  'seminar',
  
  // Practice areas
  'education attorney',
  'civil rights attorney',
  'employment discrimination',
  'administrative law'
];

// Semantic query that captures the essence of what we need
export const SEMANTIC_QUERY = `
Adjunct professor for LAW 755 Title IX Law course.

Seeking a qualified legal professional with:
- Deep expertise in Title IX law and regulations
- Experience with sexual misconduct cases in educational settings
- Knowledge of federal education law and civil rights
- Understanding of Title IX enforcement and compliance
- Preferably prior teaching experience in education law, civil rights, or Title IX
- Practical experience with Title IX investigations, policies, or litigation
- Familiarity with campus sexual misconduct adjudication

The ideal candidate would have direct Title IX experience either through:
1. Legal practice representing schools or individuals in Title IX matters
2. Compliance work at educational institutions
3. Title IX coordination or investigation experience
4. Litigation involving Title IX claims
5. Academic research or teaching in this area
`;

/**
 * Score a candidate using traditional ATS keyword matching
 * Returns a strength rating and detailed breakdown
 */
export function scoreWithATS(resumeText) {
  const text = resumeText.toLowerCase();
  let score = 0;
  const foundKeywords = [];
  const missedKeywords = [];
  
  ATS_KEYWORDS.forEach(keyword => {
    const regex = new RegExp(`\\b${keyword.toLowerCase()}\\b`, 'g');
    const matches = text.match(regex);
    
    if (matches) {
      score += matches.length;
      foundKeywords.push({
        keyword,
        count: matches.length
      });
    } else {
      missedKeywords.push(keyword);
    }
  });
  
  // Calculate percentage match
  const matchPercentage = (foundKeywords.length / ATS_KEYWORDS.length * 100).toFixed(1);
  
  // Determine strength rating based on score
  let strengthRating;
  let strengthClass;
  
  if (score >= 15) {
    strengthRating = "Very Strong";
    strengthClass = "very-strong";
  } else if (score >= 10) {
    strengthRating = "Strong";
    strengthClass = "strong";
  } else if (score >= 5) {
    strengthRating = "Medium";
    strengthClass = "medium";
  } else if (score >= 2) {
    strengthRating = "Weak";
    strengthClass = "weak";
  } else {
    strengthRating = "Very Weak";
    strengthClass = "very-weak";
  }
  
  return {
    score,
    strengthRating,
    strengthClass,
    matchPercentage: parseFloat(matchPercentage),
    foundKeywords,
    missedKeywords,
    totalKeywords: ATS_KEYWORDS.length,
    method: "Keyword-Based ATS"
  };
}

/**
 * Convert semantic similarity score to strength rating
 */
export function semanticScoreToStrength(similarity) {
  const simPercent = parseFloat(similarity);
  
  // Realistic thresholds for semantic similarity:
  // 70%+ = Very Strong (highly relevant)
  // 60-70% = Strong (relevant match)
  // 50-60% = Medium (moderate relevance)
  // 40-50% = Weak (low relevance)
  // <40% = Very Weak (not relevant)
  
  if (simPercent >= 70) {
    return { rating: "Very Strong", class: "very-strong" };
  } else if (simPercent >= 60) {
    return { rating: "Strong", class: "strong" };
  } else if (simPercent >= 50) {
    return { rating: "Medium", class: "medium" };
  } else if (simPercent >= 40) {
    return { rating: "Weak", class: "weak" };
  } else {
    return { rating: "Very Weak", class: "very-weak" };
  }
}

/**
 * Analyze why ATS might fail for Title IX search
 */
export function analyzeATSFailures(resumeText) {
  const text = resumeText.toLowerCase();
  const failures = [];
  
  // Check for semantic matches that ATS would miss
  const semanticMatches = [
    {
      concept: "Title IX expertise",
      atsKeywords: ["Title IX", "Title 9"],
      semanticEquivalents: [
        "federal education amendment",
        "sex-based discrimination in education",
        "education amendments of 1972",
        "20 U.S.C. § 1681"
      ]
    },
    {
      concept: "Sexual misconduct experience",
      atsKeywords: ["sexual misconduct", "sexual harassment"],
      semanticEquivalents: [
        "sexual assault",
        "sexual violence",
        "gender-based violence",
        "intimate partner violence",
        "dating violence",
        "stalking"
      ]
    },
    {
      concept: "Investigation experience",
      atsKeywords: ["investigation", "investigator"],
      semanticEquivalents: [
        "fact-finding",
        "inquiry",
        "examining complaints",
        "case review",
        "evidence gathering"
      ]
    },
    {
      concept: "Compliance work",
      atsKeywords: ["compliance", "coordinator"],
      semanticEquivalents: [
        "policy development",
        "regulatory adherence",
        "grievance procedures",
        "institutional policies"
      ]
    }
  ];
  
  semanticMatches.forEach(match => {
    const hasATSKeyword = match.atsKeywords.some(kw => 
      text.includes(kw.toLowerCase())
    );
    
    const hasSemanticEquivalent = match.semanticEquivalents.some(equiv =>
      text.includes(equiv.toLowerCase())
    );
    
    if (!hasATSKeyword && hasSemanticEquivalent) {
      const foundEquivs = match.semanticEquivalents.filter(equiv =>
        text.includes(equiv.toLowerCase())
      );
      
      failures.push({
        concept: match.concept,
        missedKeywords: match.atsKeywords,
        foundInstead: foundEquivs,
        explanation: `ATS looks for exact terms like "${match.atsKeywords.join('", "')}" but this candidate has relevant experience described as "${foundEquivs.join('", "')}"`
      });
    }
  });
  
  return failures;
}
