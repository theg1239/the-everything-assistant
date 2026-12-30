const { test } = require('node:test')
const assert = require('node:assert/strict')
const RedditScraper = require('../scrapers/reddit-scraper')

test('extracts post and comment text from nested Reddit markup', () => {
  const html = `
    <shreddit-post id="t3_one">
      <div slot="text-body"><p class="md">Exam <strong>schedule</strong></p></div>
    </shreddit-post>
    <shreddit-comment thingid="t1_two">
      <div slot="comment"><p class="md">Friday &amp; Saturday</p></div>
    </shreddit-comment>
  `

  const posts = RedditScraper.prototype.parsePosts(html)
  const comments = RedditScraper.prototype.parseComments(html)
  assert.equal(posts.length, 1)
  assert.equal(posts[0].content, 'Exam schedule')
  assert.equal(comments.length, 1)
  assert.equal(comments[0].content, 'Friday & Saturday')
})
