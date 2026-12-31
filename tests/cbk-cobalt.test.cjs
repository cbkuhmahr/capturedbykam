// Presentation regressions: run `node --test tests/cbk-cobalt.test.cjs`.
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const pages=['index.html','portfolio.html','about.html','book.html','shop.html','gallery.html','client.html','admin.html','campaign-admin.html','senior-portraits/index.html','promotions/index.html','payment-instructions.html','photo-day.html','qr.html','cards.html','candles.html','prints.html','postcards.html','puzzles.html','play/index.html'];
test('All CBK operational and public surfaces share the cobalt design layer',()=>{for(const page of pages){const html=read(page);assert.match(html,/<body[^>]+class="[^\"]*cbk-cobalt/,page);assert.match(html,/href="\/assets\/css\/cbk-cobalt\.css\?v=/,page);}assert.match(read('assets/css/cbk-cobalt.css'),/--cbk-cobalt:#0047ab/);});
test('Homepage uses dedicated routes for the portfolio and event photo shop', () => {
  const html = read('index.html');
  const portfolio = read('portfolio.html');
  assert.match(html, /class="cobalt-hero"/);
  assert.match(html, /src="\/assets\/img\/cbk-hero-bridge\.jpg"/);
  assert.match(html, /Every frame\.<br>Every project\./);
  assert.match(html, /id="cbk-senior-holiday"/);
  assert.match(html, /href="\/portfolio\.html">Portfolio/);
  assert.match(html, /cobalt-mobile-nav[^\n]+href="\/shop\.html">Find your photos/);
  assert.match(html, /cobalt-actions[^\n]+href="\/shop\.html">Find your photos/);
  assert.doesNotMatch(html, /cbk-ticker|Selected Work|event-photos|featuredWorkGrid|assets\/js\/home\.js/i);
  assert.match(portfolio, /data-portfolio-photo/);
  assert.doesNotMatch(portfolio, /cbk-shop|cbk_shop_projects|cbk-delivery|api\/admin-api/);
});
test('Admin workflows and client delivery IDs are retained',()=>{for(const id of ['loginForm','loginPin','totpLoginForm','adminDashboard','projectForm','uploadForm','editProjectForm','paidPanel','deliveries','adminProjects','adminBookings','adminOrders','securityCard'])assert.match(read('admin.html'),new RegExp(`id="${id}"`));for(const id of ['unlock','client','controls','photos'])assert.match(read('client.html'),new RegExp(`id="${id}"`));assert.match(read('client.html'),/noindex,nofollow,noarchive/);assert.match(read('client.html'),/assets\/js\/client\.js/);assert.match(read('admin.html'),/assets\/js\/delivery-admin\.js/);});
test('Checkout controls and routing remain intact',()=>{for(const id of ['orderForm','orderDrawer','reviewButton','selectedCodes','orderTotal','expressCheckout','applePayButton','googlePay','cashAppPay','cardContainer','manualPaymentFallback','paymentSuccess','downloadLinks'])assert.match(read('gallery.html'),new RegExp(`id="${id}"`));const cfg=JSON.parse(read('vercel.json'));assert.ok(cfg.rewrites.some(r=>r.source==='/g'&&r.destination==='/client.html'));});
test('About includes Kam’s introduction and supplied portrait', () => {
  const html = read('about.html');
  assert.match(html, /Kamar Mosley/);
  assert.match(html, /<cite>The Eastern Echo<\/cite> at Eastern Michigan University/);
  assert.match(html, /<img[^>]+src="\/assets\/img\/kamar-mosley-portrait\.webp"/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/img/kamar-mosley-portrait.webp')));
});
test('The booking promotion uses the Cobalt theme and keeps the established route', () => {
  const html = read('book.html');
  assert.match(html, /id="senior-promo" class="booking-special"/);
  assert.match(html, /class="booking-special-link" href="\/senior-portraits\/"/);
  assert.doesNotMatch(html, /#f3693b/i);
});
