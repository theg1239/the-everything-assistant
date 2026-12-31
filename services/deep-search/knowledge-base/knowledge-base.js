require('dotenv').config({ quiet: true })

const { Pool } = require('pg')
const logger = require('../utils/logger')

class KnowledgeBase {
  constructor() {
    const knowledgeDbUrl = process.env.REDDIT_DATABASE
    if (!knowledgeDbUrl) {
      throw new Error('REDDIT_DATABASE must be configured')
    }

    this.pool = new Pool({
      connectionString: knowledgeDbUrl,
    })
    logger.info('Knowledge DB configured: REDDIT_DATABASE')
  }

  async initialize() {
    try {
      await this.createTables()
      logger.info('Knowledge base initialized successfully')
    } catch (error) {
      logger.error('Error initializing knowledge base:', error)
      throw error
    }
  }

  async migrate() {
    try {
      await this.createTables()
      await this.migrateVideoColumn()
      logger.info('Knowledge base migrations completed successfully')
    } catch (error) {
      logger.error('Error migrating knowledge base:', error)
      throw error
    }
  }

  async migrateVideoColumn() {
    try {
      const checkVideoColumnSQL = `
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'reddit_posts' 
          AND column_name = 'video'
      `

      const result = await this.pool.query(checkVideoColumnSQL)

      if (result.rows.length === 0) {
        logger.info('Adding video column to reddit_posts table...')
        const addVideoColumnSQL = `
          ALTER TABLE reddit_posts 
          ADD COLUMN video JSONB;
        `
        await this.pool.query(addVideoColumnSQL)
        logger.info('Video column migration completed successfully')
      }
    } catch (error) {
      logger.error('Error during video column migration:', error)
      throw error
    }
  }

  async createTables() {
    const createTablesSQL = `
      -- Posts table
      CREATE TABLE IF NOT EXISTS reddit_posts (
        id SERIAL PRIMARY KEY,
        reddit_id VARCHAR(50) UNIQUE NOT NULL,
        subreddit VARCHAR(100) NOT NULL,
        title TEXT NOT NULL,
        content TEXT,
        author VARCHAR(100),
        created_utc TIMESTAMP NOT NULL,
        upvotes INTEGER DEFAULT 0,
        downvotes INTEGER DEFAULT 0,
        score INTEGER DEFAULT 0,
        num_comments INTEGER DEFAULT 0,
        url TEXT,
        permalink TEXT,
        is_video BOOLEAN DEFAULT FALSE,
        post_type VARCHAR(20),
        images JSONB,
        video JSONB, -- Store video data and analysis
        extracted_text TEXT,
        tags TEXT[],
        processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      -- Comments table
      CREATE TABLE IF NOT EXISTS reddit_comments (
        id SERIAL PRIMARY KEY,
        reddit_id VARCHAR(50) UNIQUE NOT NULL,
        post_reddit_id VARCHAR(50) NOT NULL,
        parent_comment_id VARCHAR(50),
        subreddit VARCHAR(100) NOT NULL,
        author VARCHAR(100),
        content TEXT NOT NULL,
        created_utc TIMESTAMP NOT NULL,
        upvotes INTEGER DEFAULT 0,
        downvotes INTEGER DEFAULT 0,
        score INTEGER DEFAULT 0,
        depth INTEGER DEFAULT 0,
        is_submitter BOOLEAN DEFAULT FALSE,        tags TEXT[],
        processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      -- Subreddit statistics
      CREATE TABLE IF NOT EXISTS subreddit_stats (
        id SERIAL PRIMARY KEY,
        subreddit VARCHAR(100) UNIQUE NOT NULL,
        total_posts INTEGER DEFAULT 0,
        total_comments INTEGER DEFAULT 0,
        avg_score FLOAT DEFAULT 0,
        last_scraped TIMESTAMP,
        active BOOLEAN DEFAULT TRUE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `
    await this.pool.query(createTablesSQL)
  }

  async storePost(postData) {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      const insertPostSQL = `
        INSERT INTO reddit_posts (
          reddit_id, subreddit, title, content, author, created_utc,
          upvotes, downvotes, score, num_comments, url, permalink,
          is_video, post_type, images, video, extracted_text, tags
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18
        )
        ON CONFLICT (reddit_id) DO UPDATE SET
          title       = EXCLUDED.title,
          content     = EXCLUDED.content,
          author      = EXCLUDED.author,
          created_utc = EXCLUDED.created_utc,
          url         = EXCLUDED.url,
          permalink   = EXCLUDED.permalink,
          is_video    = EXCLUDED.is_video,
          post_type   = EXCLUDED.post_type,
          images      = EXCLUDED.images,
          extracted_text = EXCLUDED.extracted_text,
          tags        = EXCLUDED.tags,
          upvotes     = EXCLUDED.upvotes,
          downvotes   = EXCLUDED.downvotes,
          score       = EXCLUDED.score,
          num_comments= EXCLUDED.num_comments,
          video       = EXCLUDED.video,
          updated_at  = CURRENT_TIMESTAMP
        RETURNING id
      `
      const result = await client.query(insertPostSQL, [
        postData.reddit_id,
        postData.subreddit,
        postData.title,
        postData.content,
        postData.author,
        postData.created_utc,
        postData.upvotes,
        postData.downvotes,
        postData.score,
        postData.num_comments,
        postData.url,
        postData.permalink,
        postData.is_video,
        postData.post_type,
        JSON.stringify(postData.images),
        JSON.stringify(postData.video || null),
        postData.extracted_text,
        postData.tags,
      ])

      const postId = result.rows[0].id
      await this.updateSubredditStats(client, postData.subreddit)

      await client.query('COMMIT')
      logger.info(`Stored post ${postData.reddit_id} in knowledge base`)
      return postId
    } catch (error) {
      await client.query('ROLLBACK')

      logger.error(`Error storing post ${postData.reddit_id}:`, error)
      throw error
    } finally {
      client.release()
    }
  }

  async storeComment(commentData) {
    if (!commentData.reddit_id) {
      const error = new Error('Comment reddit_id is required')
      logger.error(`Error storing comment unknown:`, error)
      throw error
    }
    if (!commentData.content || !commentData.content.trim()) {
      const error = new Error('Comment content is required')
      logger.error(`Error storing comment ${commentData.reddit_id}:`, error)
      throw error
    }

    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      const insertCommentSQL = `
        INSERT INTO reddit_comments (
          reddit_id, post_reddit_id, parent_comment_id, subreddit, author,
          content, created_utc, upvotes, downvotes, score, depth,
          is_submitter, tags
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13
        )
        ON CONFLICT (reddit_id) DO UPDATE SET
          post_reddit_id = EXCLUDED.post_reddit_id,
          parent_comment_id = EXCLUDED.parent_comment_id,
          author      = EXCLUDED.author,
          content     = EXCLUDED.content,
          created_utc = EXCLUDED.created_utc,
          upvotes     = EXCLUDED.upvotes,
          downvotes   = EXCLUDED.downvotes,
          score       = EXCLUDED.score
        RETURNING id
      `
      const result = await client.query(insertCommentSQL, [
        commentData.reddit_id,
        commentData.post_reddit_id,
        commentData.parent_comment_id,
        commentData.subreddit,
        commentData.author,
        commentData.content,
        commentData.created_utc,
        commentData.upvotes,
        commentData.downvotes,
        commentData.score,
        commentData.depth,
        commentData.is_submitter,
        commentData.tags,
      ])

      const commentId = result.rows[0].id
      await client.query('COMMIT')
      return commentId
    } catch (error) {
      await client.query('ROLLBACK')

      if (error.message && error.message.includes('null value in column "reddit_id"')) {
        logger.error(`Comment reddit_id validation failed: ${JSON.stringify(commentData)}`)
        throw new Error(
          `Comment reddit_id cannot be null. Comment data: ${JSON.stringify(commentData)}`
        )
      }

      logger.error(`Error storing comment ${commentData.reddit_id || 'unknown'}:`, error)
      throw error
    } finally {
      client.release()
    }
  }

  async updateSubredditStats(client, subreddit) {
    const statsSQL = `
      INSERT INTO subreddit_stats (
        subreddit, total_posts, total_comments, avg_score, last_scraped
      )
      SELECT
        $1,
        COUNT(DISTINCT p.id),
        COUNT(DISTINCT c.id),
        AVG(p.score),
        CURRENT_TIMESTAMP
      FROM reddit_posts p
      LEFT JOIN reddit_comments c
        ON c.post_reddit_id = p.reddit_id
      WHERE p.subreddit = $2
      ON CONFLICT (subreddit) DO UPDATE SET
        total_posts    = EXCLUDED.total_posts,
        total_comments = EXCLUDED.total_comments,
        avg_score      = EXCLUDED.avg_score,
        last_scraped   = EXCLUDED.last_scraped,
        updated_at     = CURRENT_TIMESTAMP
    `
    await client.query(statsSQL, [subreddit, subreddit])
  }

  async getStatistics() {
    const statsSQL = `
      SELECT
        COUNT(DISTINCT subreddit) AS total_subreddits,
        COUNT(*)                  AS total_posts,
        (SELECT COUNT(*) FROM reddit_comments)  AS total_comments,
        AVG(score)                AS avg_post_score,
        MAX(created_utc)          AS latest_post
      FROM reddit_posts
    `
    const res = await this.pool.query(statsSQL)
    return res.rows[0]
  }

  async getSubredditStats() {
    const res = await this.pool.query(`
      SELECT *
      FROM subreddit_stats
      WHERE active = true
      ORDER BY total_posts DESC
    `)
    return res.rows
  }

  async cleanup() {
    await this.pool.end()
  }
}

module.exports = KnowledgeBase
