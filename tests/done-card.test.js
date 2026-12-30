'use strict';
/* The done card after a download (le-done.js), where-your-work-is-kept popover (le-studio-backup.js), Print beside Download. */
const cases = {};

cases['download no longer shows the done card (share / email / WhatsApp / saved notification removed)'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.openPanel(page, 'export', { tab: 'image' });
  const dl = await h.capture(page, () => page.locator('#sx-panel-body .sxe-actions [data-act="download"]').click());
  await page.waitForTimeout(600);
  h.assert.equal(await page.locator('.le-done').count(), 0, 'no done card');
  h.assert(/\.(png|jpg|jpeg|webp)$/i.test(dl.name), 'file downloaded: ' + dl.name);
  h.assert.noErrors(page);
};

cases['Print sits beside Download in the Download panel'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await page.locator('#sx-panel-body .sxe-actions [data-act="print"]').count(), 1, 'Print in the action bar');
  h.assert.equal(await page.locator('#sx-panel-body [data-act="print"]').count(), 1, 'only one Print');
  h.assert(/Print/.test(await page.textContent('#sx-panel-body .sxe-actions [data-act="print"]')), 'labelled');
};

cases['the save status explains where work is kept, with backup actions'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await page.click('#sx-save');
  await page.waitForSelector('.sx-pop-saveinfo');
  const t = await page.textContent('.sx-pop-saveinfo');
  h.assert(/kept in this browser on this device/.test(t) && /not uploaded/.test(t) && /Clearing this browser/.test(t), t);
  h.assert(/Save a backup file/.test(t) && /Open a backup/.test(t), 'actions');
  const f = await h.capture(page, () => page.click('.sx-pop-saveinfo [data-cmd="exportProject"]'));
  h.assert(/\.jepack$/.test(f.name), f.name);
  h.assert.noErrors(page);
};

module.exports = cases;
