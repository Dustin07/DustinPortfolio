const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');
test('informational footer links have a wrapping group on Projects and Experience only', () => {
  for (const name of ['work.html', 'experience.html']) {
    const html = read(name);
    assert.match(html, /rel="stylesheet" href="portfolio-footer\.css\?v=[a-f0-9]+"/);
    assert.match(html, /Dustin Leung<\/span> <nav class="portfolio-footer-links"[^>]*><a href="outside-engineering\.html"[^>]*>Outside engineering<\/a> <a href="about-dustin\.md"[^>]*>Plain-text profile<\/a><\/nav>/);
  }
  for (const name of ['index.html', 'contact.html']) assert.doesNotMatch(read(name), /<footer\b|portfolio-footer\.css/);
  assert.match(read('portfolio-footer.css'), /flex-wrap: wrap;[^}]*gap:/s);
});
