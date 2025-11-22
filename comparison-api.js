/**
 * Comparison API for ATS vs Semantic Search Demo
 * 
 * This provides endpoints to compare traditional ATS with your semantic system
 */

import express from 'express';
import pg from 'pg';
import { keywordBasedATS, advancedKeywordATS, analyzeATSLimitations } from './ats-simulator.js';
import { generateEmbedding } from '../embeddings.js';

const router = express.Router();

// Database connection - will be set by the main server
let pool;

/**
 * GET /api/demo/compare
 * Compare traditional ATS vs semantic search
 * 
 * Query params:
 * - query: The search query (e.g., "tax law attorney")
 * - limit: Number of results to return (default: 10)
 */
router.get('/compare', async (req, res) => {
  try {
    const { query, limit = 10 } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    
    // Fetch all resumes from database
    const resumesResult = await pool.query(`
      SELECT 
        r.resume_id as id,
        a.name,
        r.extracted_text as text
      FROM resumes r
      JOIN applicants a ON r.applicant_id = a.applicant_id
      WHERE r.extracted_text IS NOT NULL
      ORDER BY r.uploaded_at DESC
    `);
    
    const resumes = resumesResult.rows;
    
    // 1. Traditional ATS Results
    const atsResults = keywordBasedATS(resumes, query)
      .slice(0, parseInt(limit));
    
    // 2. Your Semantic Search Results (using same logic as chatbot)
    const queryEmbedding = await generateEmbedding(query);
    const vectorString = `[${queryEmbedding.join(',')}]`;
    const semanticResult = await pool.query(
      `
      SELECT 
        r.resume_id as id,
        a.name,
        r.extracted_text as text,
        1 - (r.embedding <=> $1::vector) as similarity
      FROM resumes r
      JOIN applicants a ON r.applicant_id = a.applicant_id
      WHERE r.embedding IS NOT NULL
      ORDER BY r.embedding <=> $1::vector
      LIMIT $2
      `,
      [vectorString, parseInt(limit)]
    );
    
    const semanticResults = semanticResult.rows.map(row => ({
      id: row.id,
      name: row.name,
      similarity: (row.similarity * 100).toFixed(2),
      text: row.text
    }));
    
    // 3. Analyze differences
    const analysis = {
      totalResumes: resumes.length,
      query,
      atsTop3: atsResults.slice(0, 3).map(r => r.name),
      semanticTop3: semanticResults.slice(0, 3).map(r => r.name),
      rankingDifferences: [],
      atsLimitations: []
    };
    
    // Find candidates ranked very differently
    semanticResults.forEach((semantic, idx) => {
      const atsRank = atsResults.findIndex(ats => ats.id === semantic.id);
      const rankDifference = Math.abs(atsRank - idx);
      
      if (rankDifference > 3 && atsRank !== -1) {
        const limitations = analyzeATSLimitations(semantic.text, query);
        analysis.rankingDifferences.push({
          name: semantic.name,
          semanticRank: idx + 1,
          atsRank: atsRank + 1,
          difference: rankDifference,
          limitations
        });
      }
    });
    
    res.json({
      success: true,
      atsResults,
      semanticResults,
      analysis
    });
    
  } catch (error) {
    console.error('Comparison error:', error);
    res.status(500).json({ error: 'Failed to perform comparison' });
  }
});

/**
 * GET /api/demo/ats-only
 * Run only the traditional ATS search
 */
router.get('/ats-only', async (req, res) => {
  try {
    const { query, limit = 10 } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    
    const resumesResult = await pool.query(`
      SELECT 
        r.resume_id as id,
        a.name,
        r.extracted_text as text
      FROM resumes r
      JOIN applicants a ON r.applicant_id = a.applicant_id
      WHERE r.extracted_text IS NOT NULL
    `);
    
    const results = keywordBasedATS(resumesResult.rows, query)
      .slice(0, parseInt(limit));
    
    res.json({
      success: true,
      method: 'Traditional Keyword-Based ATS',
      results
    });
    
  } catch (error) {
    console.error('ATS search error:', error);
    res.status(500).json({ error: 'Failed to perform ATS search' });
  }
});

/**
 * GET /api/demo/semantic-only
 * Run only your semantic search
 */
router.get('/semantic-only', async (req, res) => {
  try {
    const { query, limit = 10 } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    
    const queryEmbedding = await generateEmbedding(query);
    const vectorString = `[${queryEmbedding.join(',')}]`;
    const result = await pool.query(
      `
      SELECT 
        r.resume_id as id,
        a.name,
        r.extracted_text as text,
        1 - (r.embedding <=> $1::vector) as similarity
      FROM resumes r
      JOIN applicants a ON r.applicant_id = a.applicant_id
      WHERE r.embedding IS NOT NULL
      ORDER BY r.embedding <=> $1::vector
      LIMIT $2
      `,
      [vectorString, parseInt(limit)]
    );
    
    const results = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      similarity: (row.similarity * 100).toFixed(2)
    }));
    
    res.json({
      success: true,
      method: 'Semantic Vector Search',
      results
    });
    
  } catch (error) {
    console.error('Semantic search error:', error);
    res.status(500).json({ error: 'Failed to perform semantic search' });
  }
});

// Allow setting the pool from the main server
export function setPool(dbPool) {
  pool = dbPool;
}

export default router;
