/**
 * Title IX Course Demo API
 * Specialized endpoint for LAW 755 demonstration
 */

import express from 'express';
import OpenAI from 'openai';
import { generateEmbedding } from './embeddings.js';
import { 
  COURSE_INFO, 
  SEMANTIC_QUERY, 
  scoreWithATS, 
  semanticScoreToStrength,
  analyzeATSFailures 
} from './title-ix-demo.js';

const router = express.Router();
let pool;
let openai; // Initialize later after env is loaded

export function setPool(dbPool) {
  pool = dbPool;
}

/**
 * GET /api/demo/title-ix
 * Find the best candidates for LAW 755 Title IX Law course
 * Shows ATS (keyword matching) vs Our AI Chatbot (GPT analysis)
 */
router.get('/title-ix', async (req, res) => {
  try {
    console.log('Starting Title IX demo - ATS vs GPT Chatbot...');
    
    // Initialize OpenAI if not already done
    if (!openai) {
      openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
    
    // Step 1: Get top candidates using semantic search (same as chatbot)
    const queryEmbedding = await generateEmbedding(SEMANTIC_QUERY);
    const vectorString = `[${queryEmbedding.join(',')}]`;
    
    // Use same limit as real chatbot (200 or all candidates)
    const SEARCH_LIMIT = Number(process.env.SEARCH_LIMIT || 200);
    
    const topCandidatesResult = await pool.query(`
      SELECT 
        r.resume_id as id,
        a.applicant_id,
        a.name,
        a.email,
        r.extracted_text as text,
        1 - (r.embedding <=> $1::vector) as similarity
      FROM resumes r
      JOIN applicants a ON r.applicant_id = a.applicant_id
      WHERE r.embedding IS NOT NULL AND r.extracted_text IS NOT NULL
      ORDER BY r.embedding <=> $1::vector
      LIMIT ${SEARCH_LIMIT}
    `, [vectorString]);
    
    console.log(`Found ${topCandidatesResult.rows.length} top candidates for GPT analysis`);
    
    const allCandidates = topCandidatesResult.rows;
    
    // Step 2: Score all candidates with traditional ATS (keyword matching)
    const atsResults = allCandidates.map(candidate => {
      const atsScore = scoreWithATS(candidate.text);
      return {
        id: candidate.applicant_id,
        name: candidate.name,
        email: candidate.email,
        score: atsScore.score,
        strengthRating: atsScore.strengthRating,
        strengthClass: atsScore.strengthClass,
        matchPercentage: atsScore.matchPercentage,
        foundKeywords: atsScore.foundKeywords,
        resumeText: candidate.text
      };
    }).sort((a, b) => b.score - a.score);
    
    console.log('ATS scoring complete');
    
    // Step 3: Analyze with GPT in batches (same as chatbot does)
    console.log('Starting GPT analysis in batches...');
    
    // Create batches of 15 candidates (same as production)
    const BATCH_SIZE = 15;
    const batches = [];
    for (let i = 0; i < allCandidates.length; i += BATCH_SIZE) {
      batches.push(allCandidates.slice(i, i + BATCH_SIZE));
    }
    
    console.log(`Processing ${allCandidates.length} candidates in ${batches.length} batches`);
    
    const buildBatchContext = (batch, batchNum) => {
      return batch.map((app, idx) => {
        const cleanedText = (app.text || '').replace(/\s+/g, ' ').slice(0, 15000);
        return `
CANDIDATE ${idx + 1}
ID: ${app.applicant_id}
Name: ${app.name || 'N/A'}
Email: ${app.email || 'N/A'}
Resume:
${cleanedText}
---`;
      }).join('\n');
    };
    
    const SYSTEM_PROMPT = `You are analyzing law faculty candidates for LAW 755 - Title IX Law course.

Return ONLY valid JSON:
{
  "candidates": [
    {"id": "<applicant_id>", "reason": "<detailed analysis>", "confidence": <1-5>}
  ]
}

RULE ENFORCEMENT (MANDATORY):
- Each candidate MUST have id, reason, confidence, and lawSchool.
- Extract law school name from resume.
- Provide COMPREHENSIVE reasoning with NO character limit including: ALL job titles/companies/dates, ALL publications with titles, ALL teaching experience, years of practice, notable cases/clients, certifications, bar admissions, awards, speaking engagements, professional roles - BE THOROUGH.
- Teaching or academic experience alone does NOT imply topical expertise.
- If resume lacks topic-relevant keywords (e.g., Cyber, Data, Privacy, Tax, Corporate, Environmental, Criminal, Trial), 
  confidence MUST NOT exceed 3.
- Exclude non-law candidates entirely.
- Output ONLY JSON, no text or markdown.

CONFIDENCE SCALE (STRICT - ENFORCE RIGOROUSLY):
5 = EXTREMELY RARE. Reserved for nationally recognized experts with 10+ years direct practice/teaching/publishing in this EXACT field. Must have multiple publications OR landmark cases OR taught this exact course multiple times.
   Examples: "25 years environmental litigation with Supreme Court cases" + "teaches land-use law" + "published environmental law articles"

4 = DIRECT EXPERTISE REQUIRED. Candidate must have AT LEAST ONE of these in the EXACT topic area:
   a) Published academic work (articles/books) specifically on this topic
   b) Taught this specific course (not just general law teaching)
   c) Practiced 5+ years with this topic as PRIMARY focus of their practice (not secondary duty)
   Examples that QUALIFY for 4:
   - "6 years environmental insurance coverage attorney" + "PFAS litigation expert"
   - "DOI attorney advising on public lands law for 5+ years"
   - "Taught Constitutional Law course at law school"
   Examples that DO NOT QUALIFY for 4:
   - "Corporate counsel who handled environmental compliance among other duties"
   - "General litigator who had some environmental cases"
   - "Teaches cybersecurity law" when searching for environmental law

3 = TRANSFERABLE SKILLS. General legal background with some relevance but NO direct expertise:
   - Topic appears in resume but not as primary focus
   - Related field experience (e.g., "data privacy attorney" for cyber law course)
   - Generic litigation experience with occasional topic involvement
   - Compliance role where topic is ONE OF MANY duties
   Examples: "Complex civil litigation including environmental compliance matters"

2 = TANGENTIAL CONNECTION. Topic mentioned in passing or very weak correlation:
   - Corporate role with topic as minor/secondary duty
   - No publications, no teaching, no primary practice in topic
   - Keyword appears but without substantive evidence
   Examples: "General corporate counsel with some environmental compliance responsibilities"

1 = MINIMAL TO NO RELATION. Almost no connection to topic area.

CRITICAL ENFORCEMENT RULES:
- Corporate compliance roles: Default to confidence 2-3 UNLESS environmental/topic work is explicitly stated as PRIMARY role
- Teaching experience: Only boost confidence if teaching THIS SPECIFIC TOPIC (not just general law teaching)
- Publications: Weight heavily - published work in topic area is strong signal for confidence 4+
- Generic litigation: Default to confidence 3 unless topic is demonstrated as PRIMARY practice area
- Secondary duties: If topic appears as "among other responsibilities" → confidence 2-3 maximum
- Reduce confidence by 2 points if reasoning relies only on general teaching/practice without topic specialization
- Do not include candidates whose only qualification is that they have taught law before
- When in doubt between two confidence levels, choose the LOWER one

Always ensure valid JSON and populate all fields for every record.`;
    
    // Process batches concurrently (same as production)
    const batchPromises = batches.map(async (batch, batchIdx) => {
      const batchContext = buildBatchContext(batch, batchIdx + 1);
      const USER_PROMPT = `Course: LAW 755 - Title IX Law

Find candidates with actual Title IX expertise - not just those who mentioned "Title IX" many times.

Batch ${batchIdx + 1}/${batches.length} - Analyze these candidates:
${batchContext}

Return JSON only.`;
      
      console.log(`Batch ${batchIdx + 1}: Processing ${batch.length} candidates`);
      
      try {
        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: USER_PROMPT }
          ],
          response_format: { type: "json_object" },
          temperature: 0,
          max_tokens: 8000
        });
        
        const aiResponse = completion.choices[0].message.content;
        const cleaned = aiResponse.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        console.log(`Batch ${batchIdx + 1}: Completed`);
        return Array.isArray(parsed?.candidates) ? parsed.candidates : [];
      } catch (error) {
        console.error(`Batch ${batchIdx + 1}: Error -`, error.message);
        return [];
      }
    });
    
    // Wait for all batches to complete
    const batchResults = await Promise.all(batchPromises);
    const gptResults = batchResults.flat();
    
    console.log(`GPT analysis complete: ${gptResults.length} candidates analyzed from ${batches.length} batches`);
    
    // Step 4: Compare ATS vs GPT results
    // Sort GPT results by confidence
    const gptSorted = gptResults
      .sort((a, b) => b.confidence - a.confidence)
      .map((candidate, idx) => ({
        ...candidate,
        rank: idx + 1,
        id: parseInt(candidate.id) // Ensure ID is number for comparison
      }));
    
    // Find key differences
    const comparison = [];
    const top10GPT = gptSorted.slice(0, 10);
    
    top10GPT.forEach(gptCandidate => {
      const atsCandidate = atsResults.find(a => a.id === gptCandidate.id);
      const atsRank = atsResults.findIndex(a => a.id === gptCandidate.id) + 1;
      const candidateData = allCandidates.find(c => c.applicant_id === gptCandidate.id);
      
      if (atsCandidate && candidateData) {
        const rankDiff = atsRank - gptCandidate.rank;
        comparison.push({
          id: gptCandidate.id,
          name: candidateData.name,
          gptRank: gptCandidate.rank,
          gptConfidence: gptCandidate.confidence,
          gptReason: gptCandidate.reason,
          atsRank: atsRank,
          atsScore: atsCandidate.score,
          atsKeywords: atsCandidate.foundKeywords.slice(0, 10),
          rankDifference: Math.abs(rankDiff),
          gptFoundBetter: rankDiff > 5 // GPT ranked higher than ATS by 5+ positions
        });
      }
    });
    
    // Find where GPT significantly outperformed ATS
    const gptAdvantages = comparison.filter(c => c.gptFoundBetter && c.gptConfidence >= 4);
    
    res.json({
      success: true,
      course: COURSE_INFO,
      totalCandidates: allCandidates.length,
      
      // Traditional ATS results
      atsResults: atsResults.slice(0, 10).map((r, idx) => ({
        rank: idx + 1,
        id: r.id,
        name: r.name,
        score: r.score,
        strengthRating: r.strengthRating,
        strengthClass: r.strengthClass,
        matchPercentage: r.matchPercentage,
        foundKeywords: r.foundKeywords.slice(0, 10)
      })),
      
      // Our GPT Chatbot results
      gptResults: gptSorted.slice(0, 10).map(r => {
        const candidateData = allCandidates.find(c => c.applicant_id === r.id);
        return {
          rank: r.rank,
          id: r.id,
          name: candidateData?.name || 'Unknown',
          confidence: r.confidence,
          confidenceLabel: r.confidence === 5 ? 'Very Strong' : 
                          r.confidence === 4 ? 'Strong' : 
                          r.confidence === 3 ? 'Medium' : 
                          r.confidence === 2 ? 'Weak' : 'Very Weak',
          reason: r.reason
        };
      }),
      
      // Analysis showing why GPT is better
      analysis: {
        comparison: comparison,
        gptAdvantages: gptAdvantages,
        summary: {
          gptTop3: gptSorted.slice(0, 3).map(r => {
            const c = allCandidates.find(a => a.applicant_id === r.id);
            return c?.name || 'Unknown';
          }),
          atsTop3: atsResults.slice(0, 3).map(r => r.name),
          majorDifferences: gptAdvantages.length,
          avgRankDiff: comparison.length > 0 
            ? (comparison.reduce((sum, c) => sum + c.rankDifference, 0) / comparison.length).toFixed(1)
            : 0
        }
      }
    });
    
  } catch (error) {
    console.error('Title IX demo error:', error);
    res.status(500).json({ 
      error: 'Failed to run Title IX demo',
      details: error.message 
    });
  }
});

export default router;
