#!/usr/bin/env node
/* The Apps catalogue: every app, maker and tool page, sorted into the drawer's categories (assets/data/apps.json).
   Run from the repo root:  node scripts/build-apps.js   (node scripts/build.js runs it too)
   Sources, so a new page is listed without anyone remembering to add it:
     - every <folder>/index.html in the repo (titles from assets/data/site.json, scripts/build.js TOOLS, or the page's <title>)
     - studio deep links: the tool entries in site.json and the quick makers in assets/data/makers-index.json
   The drawer (assets/js/app.js) draws the categories with a count pill; the header search and the drawer's own search use the
   same data and the word list below (assets/js/le-find.js). tests/apps-menu.test.js checks that nothing is left out.
   The output depends only on the inputs, so running it twice changes nothing. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = 'assets/data/apps.json';
/* Folders that hold pages but are not apps for people (or are the home page's helpers). */
const NOT_APPS = /^(help|assets|docs|tests|scripts|labs|examples|infra|agent-kit|node_modules|dist|tools\/le-cli|schema|template-links\/.+)(\/|$)/;
/* Listed on their own at the top of the drawer, never inside a category. */
const STUDIOS = ['studio/', 'pdf-studio/', 'convert-to-pdf/', 'convert-pdf/', 'recipes/'];

/* The drawer's categories, in order. icon: a key in app.js ICONS. href: the category's own page, if it has one. */
const CATS = [
  { id: 'makers', name: 'Quick makers', icon: 'spark', href: 'quick-makers/', desc: 'A form in, a finished design out', k: 'maker makers create generate design card poster template wizard quick' },
  { id: 'documents', name: 'Business documents', icon: 'briefcase', href: null, desc: 'Invoices, quotes, payslips, receipts and formats', k: 'business document documents office paperwork format formats' },
  { id: 'design', name: 'Design and social', icon: 'collage', href: 'photo/', desc: 'Photo editor, collages, posts, brand and shapes', k: 'design social post instagram graphic editor create' },
  { id: 'photo-tools', name: 'Photo tools', icon: 'image', href: 'tools/', desc: 'Compress, resize, crop, convert and edit photos', k: 'image photo picture pic tool edit' },
  { id: 'convert', name: 'Convert files', icon: 'convert', href: 'convert-to-pdf/', desc: 'Change a file from one format to another', k: 'convert converter change format export turn into' },
  { id: 'pdf', name: 'PDF tools', icon: 'pdf', href: 'pdf/', desc: 'Sign, edit, merge, split and compress PDFs', k: 'pdf document documents doc paper' },
  { id: 'expert', name: 'Expert mode', icon: 'sliders', href: 'expert/', desc: 'RAW, HDR, grading, retouching and relighting', k: 'expert pro professional advanced photographer' },
  { id: 'recipes', name: 'Recipes', icon: 'recipes', href: 'recipes/', desc: 'Photo looks and edits you apply in one go', k: 'recipe recipes preset look batch' },
  { id: 'privacy', name: 'Privacy and safety', icon: 'shield', href: 'privacy-tools/', desc: 'Check photos and PDFs before you share them', k: 'privacy private safe safety secure hide hidden' },
  { id: 'text', name: 'Text and developer', icon: 'code', href: null, desc: 'Words, codes, passwords, JSON and units', k: 'text developer dev code utility utilities' },
  { id: 'agents', name: 'For AI agents', icon: 'code', href: 'ai-agents/', desc: 'Agent mode, command line and file formats', k: 'ai agent agents automation llm robot' },
  { id: 'more', name: 'Settings and help', icon: 'info', href: null, desc: 'Install, storage, themes, licences and about', k: 'help about settings app' }
];

/* A page or link that belongs somewhere the rules below would not put it. */
const PLACE = {
  'svg-shape-generator/': 'design', 'svg-shape-generator/studio/': 'design', 'mockup-generator/': 'design', 'mockup-generator/studio/': 'design', 'gradient-maker/studio/': 'design', 'pattern-maker/': 'design', 'pattern-maker/studio/': 'design', 'chart-maker/': 'design', 'qr-code-maker/': 'design',
  'qr-code-generator/': 'design', 'favicon-generator/': 'design', 'color-picker/': 'design', 'fonts/': 'design', 'font-library/': 'design',
  'brand-kit/': 'design', 'brand-file/': 'agents', 'design-templates/': 'design', 'template-links/': 'design', 'embed-a-design/': 'design', 'embed/': 'design',
  'background-remover/': 'photo-tools', 'object-remover/': 'photo-tools', 'photo-enhancer/': 'photo-tools', 'upscale-image/': 'photo-tools', 'photo-to-sketch/': 'photo-tools', 'photo-to-painting/': 'photo-tools', 'photo-to-cartoon/': 'photo-tools', 'photo-backgrounds/': 'photo-tools', 'add-text-to-photo/': 'design',
  'recipes/studio/': 'recipes', 'batch-edit/': 'recipes', 'process-replay/': 'recipes', 'bulk-create/': 'makers', 'bulk-certificates/': 'makers',
  'verify/': 'privacy', 'fingerprint-receipt/': 'privacy', 'image-converter/': 'convert', 'jpg-to-pdf/': 'convert', 'pdf-to-jpg/': 'convert',
  'word-to-pdf/': 'convert', 'scan-to-pdf/': 'pdf', 'pdf-tables-to-excel/': 'convert', 'compare-pdfs/': 'pdf', 'device-check/': 'more',
  'color-converter/': 'text', 'image-to-base64/': 'text', 'about/': 'more', 'licenses/': 'more', 'install/': 'more', 'storage-manager/': 'more',
  'themes/': 'more', 'privacy-proof/': 'privacy', 'it-teams/': 'more', 'open-design-format/': 'agents', 'design-as-code/': 'agents',
  'quick-makers/': 'makers', 'passport-size-photo-maker/': 'photo-tools', 'collage-maker/': 'design', 'carousel-maker/': 'design', 'thumbnail-maker/': 'design',
  'screenshot-beautifier/': 'design', 'photo-editor/': 'design', 'photo-privacy/': 'privacy', 'watermark-image/': 'photo-tools', 'watermark-pdf/': 'pdf',
  'password-generator/': 'text', 'hash-generator/': 'text', 'resume-builder/': 'makers', 'wedding-sneak-peek/': 'design', 'hra-proof-pack/': 'documents',
  'invoice-maker/': 'documents', 'quotation-format/': 'documents', 'gst-bill-format/': 'documents', 'gst-invoice-format/': 'documents', 'credit-note-format/': 'documents',
  'delivery-challan-format/': 'documents', 'salary-slip-format/': 'documents', 'payslip-maker/': 'documents', 'rent-receipt-generator/': 'documents',
  'purchase-order-maker/': 'documents', 'proforma-invoice/': 'documents', 'vat-invoice-uk/': 'documents', 'packing-list-maker/': 'documents', 'printables/': 'makers', 'social-media-templates/': 'design', 'social-media-sizes/': 'design', 'export-every-size/': 'design',
  'gallery/': 'photo-tools', 'gradient-maker/': 'design'
};
/* The Gradient maker: /gradient-maker/ when that page is in the repo, else the Design Studio's gradient backgrounds. */
const GRADIENT = fs.existsSync(path.join(ROOT, 'gradient-maker', 'index.html')) ? 'gradient-maker/' : 'studio/?tool=gradients';
PLACE[GRADIENT] = 'design';
const GRADIENT_PIC = 'assets/photos/help/background-generators/gradient-backgrounds.webp';
/* Shortcuts shown above every other result when the query names their subject (any of the words, typos allowed):
   a search that mentions gradients offers the Gradient maker first. */
const PINS = [
  { id: 'gradient', name: 'Open Gradient maker', href: GRADIENT, desc: 'Make a linear, radial or mesh gradient for a background or wallpaper',
    words: ['gradient', 'ombre', 'colour fade', 'color fade', 'colour gradient', 'color gradient', 'mesh gradient', 'linear gradient', 'radial gradient', 'grainy gradient', 'gradient background', 'gradient wallpaper', 'gradient maker', 'gradient generator'] },
  { id: 'pattern', name: 'Open Pattern maker', href: 'pattern-maker/', desc: 'Make seamless stripes, polka dots, tiles or icon patterns',
    words: ['pattern', 'seamless pattern', 'repeating pattern', 'repeat pattern', 'pattern maker', 'pattern generator', 'stripes', 'striped', 'polka', 'polka dot', 'polkadot', 'gingham', 'tartan', 'plaid', 'houndstooth', 'chevron', 'argyle', 'zigzag', 'checkerboard', 'honeycomb', 'terrazzo', 'scallop', 'bauhaus', 'leopard print', 'animal print', 'wrapping paper'] }
];
/* What people type for a job whose page they cannot name: these pages come first, in this order. Photo, picture, pic and
   image count as the same word. not: words that mean something else is wanted. */
const FIND_PRIVATE = ['find-sensitive-data/', 'redact-pdf/', 'studio/?tool=redact'];
const LEADS = [
  { words: ['leopard print', 'animal print', 'zebra print'], not: ['pdf'], to: ['pattern-maker/studio/?pattern=leopard-spots', 'pattern-maker/'] },
  { words: ['aadhaar', 'aadhar', 'adhaar', 'adhar', 'aadhaar number', 'pan number', 'pan card number', 'hide number', 'account number', 'card number', 'social security number', 'bank statement', 'hide phone number', 'remove phone number', 'hide address', 'hide name', 'personal details', 'private details', 'sensitive data', 'black out number', 'blackout number'], not: ['page', 'excel', 'photo', 'add', 'qr'], to: FIND_PRIVATE },
  { words: ['blackout', 'black out', 'censor', 'hide text', 'hide word', 'hide information', 'hide part', 'cover text', 'redact'], not: ['photo', 'face', 'white'], to: ['redact-pdf/', 'find-sensitive-data/', 'studio/?tool=redact'] },
  { words: ['sketch', 'drawing', 'pencil', 'charcoal', 'line art', 'colouring page', 'coloring page', 'colouring book', 'coloring book', 'photo outline', 'blueprint'], not: ['pdf', 'sign', 'signature', 'vector', 'svg', 'logo', 'draw shape', 'pen tool'], to: ['photo-to-sketch/', 'studio/?tool=sketch'] },
  { words: ['painting', 'oil paint', 'oil painting', 'watercolour', 'watercolor', 'impressionist', 'paint effect', 'photo art', 'photo to art', 'artistic'], not: ['pdf', 'wall', 'house'], to: ['photo-to-painting/', 'studio/?tool=painting'] },
  { words: ['cartoon', 'comic', 'anime', 'avatar', 'caricature', 'pop art', 'pixel art', 'low poly', 'linocut', 'toon'], not: ['pdf'], to: ['photo-to-cartoon/', 'studio/?tool=cartoon'] },
  { words: ['4k', '8k', 'bigger photo', 'photo bigger', 'photo larger', 'larger photo', 'enlarge photo', 'photo hd', 'hd photo', 'photo higher resolution', 'increase photo resolution', 'increase resolution', 'higher resolution', 'low resolution'], not: ['pdf', 'file', 'kb', 'mb'], to: ['upscale-image/', 'image-resizer/', 'photo-enhancer/'] },
  { words: ['fit instagram', 'instagram size', 'instagram crop', 'resize instagram', 'photo instagram', 'fit story', 'instagram fit', 'fit facebook', 'fit whatsapp', 'whatsapp dp', 'fit youtube'], not: ['template'], to: ['social-media-sizes/', 'image-resizer/', 'export-every-size/'] },
  { words: ['text photo', 'write photo', 'word photo', 'writing photo', 'name photo', 'type photo', 'caption photo', 'quote photo', 'text onto photo'], not: ['black', 'white', 'copy', 'extract', 'read', 'remove', 'hide', 'blur', 'behind', 'erase', 'scan', 'pdf', 'translate', 'alt', 'raw'], to: ['add-text-to-photo/'] }
];
LEADS.push(
  { words: ['photo to text', 'text from photo', 'copy text photo', 'read text photo', 'extract text', 'text out photo'], not: ['add', 'write', 'base64', 'pdf'], to: ['searchable-pdf/'] },
  { words: ['remove password', 'password remover', 'remove pdf password', 'unlock pdf', 'pdf unlocker', 'unlock', 'forgot password', 'take off password', 'password off', 'decrypt'], to: ['password-protect-pdf/'] },
  { words: ['marksheet', 'mark sheet', 'marks card', 'progress report', 'exam result'], to: ['report-card-maker/'] },
  { words: ['rate card', 'rate list', 'price card'], to: ['menu-maker/', 'catalogue-maker/'] },
  { words: ['increase photo size', 'increase photo resolution', 'make photo bigger', 'photo size increase', 'photo size bigger'], not: ['kb', 'mb'], to: ['upscale-image/', 'image-resizer/'] },
  { words: ['photo and signature', 'photo signature', 'signature photo', 'form photo', 'exam photo', 'application photo'], not: ['pdf'], to: ['resize-signature/', 'passport-size-photo-maker/', 'compress-image-to-50kb/'] },
  { words: ['gst calculator', 'tax calculator', 'calculate gst', 'vat calculator'], to: ['invoice-maker/', 'gst-bill-format/'] },
  { words: ['whatsapp sticker', 'sticker whatsapp', 'telegram sticker'], to: ['background-remover/', 'studio/?make=stickers'] },
  { words: ['change sky', 'replace sky', 'sky replacement', 'new sky', 'swap sky'], to: ['compositing/', 'studio/?mode=expert&tab=mask'] },
  { words: ['background many photo', 'background all photo', 'background bulk', 'bulk background', 'batch background', 'background multiple photo'], to: ['gallery/', 'background-remover/'] },
  { words: ['excel sheet', 'spreadsheet'], not: ['pdf', 'sticker', 'text'], to: ['pdf-tables-to-excel/', 'pdf-to-excel/', 'chart-maker/'] },
  { words: ['favicon', 'website icon', 'site icon'], to: ['favicon-generator/'] },
  { words: ['black white', 'grayscale photo'], not: ['pdf'], to: ['image-filters/', 'studio/?mode=expert&add=bw-mix'] },
  { words: ['chatgpt', 'chat gpt', 'claude', 'gemini', 'copilot', 'ai assistant', 'ai agent'], to: ['ai-agents/', 'agent-mode/'] },
  { words: ['photo collage', 'photo grid'], to: ['collage-maker/'] }
);
/* Everyday names from India, Britain and America for things the app calls something else (tests/search-words.test.js holds
   the table). only: the whole query, small words aside ("how to print" is just "print"). */
LEADS.push(
  { words: ['bio data', 'biodata', 'marriage profile'], to: ['resume-maker/', 'resume-builder/'] },
  { words: ['marriage card', 'marriage invitation', 'marriage invite', 'wedding card', 'wedding invite', 'shaadi card', 'shadi card', 'lagna patrika', 'nikah card', 'nikah invitation'], not: ['anniversary', 'thank', 'wish'], to: ['wedding-invitation-maker/', 'studio/?make=weddingsuite', 'invitation-maker/'] },
  { words: ['engagement card', 'engagement invitation', 'baby shower', 'housewarming', 'griha pravesh', 'naming ceremony', 'mundan'], to: ['invitation-maker/', 'studio/?make=qrinvite'] },
  { words: ['calendar'], to: ['calendar-maker/', 'planner-maker/'] },
  { words: ['count letter', 'letter count', 'count character', 'count word', 'word count'], to: ['word-counter/'] },
  { words: ['pay stub', 'wage slip', 'pay slip', 'salary slip'], to: ['payslip-maker/', 'salary-slip-format/'] },
  { words: ['identity card', 'student id', 'student card', 'staff card', 'visitor pass'], to: ['id-badge-maker/'] },
  { words: ['cash memo', 'cash bill', 'bill book', 'bill format', 'kaccha bill'], not: ['gst', 'rent'], to: ['invoice-maker/', 'gst-bill-format/'] },
  { words: ['letter pad', 'company letter', 'headed paper'], to: ['letterhead-maker/'] },
  { words: ['garage sale', 'yard sale', 'car boot', 'jumble sale', 'lost dog', 'lost cat', 'missing poster', 'missing cat', 'missing dog', 'sale sign'], to: ['flyer-maker/'] },
  { words: ['stamp card', 'punch card', 'reward card', 'coffee card'], to: ['loyalty-card-maker/'] },
  { words: ['price tag', 'address label', 'name label', 'jar label'], to: ['studio/?make=labels', 'studio/?make=stickers'] },
  { words: ['gift coupon', 'gift certificate', 'gift voucher'], to: ['gift-voucher-maker/'] },
  { words: ['e signature', 'e sign', 'electronic signature', 'digital signature'], to: ['pdf-editor/', 'resize-signature/'] },
  { words: ['white background'], not: ['pdf', 'png'], to: ['background-remover/', 'photo-backgrounds/'] },
  { words: ['background color', 'photo background color'], not: ['pdf', 'gradient', 'design', 'page'], to: ['photo-backgrounds/', 'background-remover/'] },
  { words: ['kb kam', 'photo kam', 'size kam'], not: ['pdf'], to: ['image-compressor/', 'image-resizer/'] },
  { words: ['photo frame', 'frame photo', 'photo border'], to: ['studio/?tool=frame', 'help/frames-and-borders/'] },
  { words: ['pound', 'kilogram', 'inch', 'feet', 'fahrenheit'], not: ['photo', 'pdf', 'print', 'passport'], to: ['unit-converter/'] },
  { words: ['print home', 'print design', 'print work', 'print poster', 'print card'], only: ['print', 'printing', 'printer', 'print page'], to: ['help/download-a-design/', 'help/send-to-print-shop/', 'printables/'] },
  { words: ['print photo', 'photo print'], not: ['passport', 'book'], to: ['studio/', 'help/send-to-print-shop/'] },
  { words: ['logo invoice', 'logo bill', 'logo letterhead'], to: ['help/brand-kit/', 'invoice-maker/', 'brand-kit/'] },
  { words: ['my work', 'my design', 'saved work', 'saved design', 'lost work'], not: ['print', 'back', 'logo'], to: ['help/your-designs/'] }
);
/* Answers that are not an app page: a place in the app, or one job inside a studio. They come first and are found only by
   their own words: words anywhere in the query, only: the whole query. act: what assets/js/app.js does in place (language,
   storage); the address does the same from any other page. */
const DIRECT = [
  { name: 'Your designs', label: 'Go to', href: 'studio/?tool=your-designs', desc: 'Everything you saved on this device',
    words: ['where are my design', 'where is my design', 'find my design', 'see my design', 'open my design', 'my saved', 'saved design', 'saved work', 'saved project', 'recent design', 'lost design', 'lost my design', 'old design', 'my project', 'where are my file', 'where is my work', 'find my work'], only: ['my design', 'my work', 'my file', 'my creations', 'your designs', 'your design', 'recent'] },
  { name: 'Change language', label: 'Settings', href: 'themes/#language', act: 'language', desc: 'Pick the language of the menus and buttons',
    words: ['change language', 'change the language', 'language setting', 'app language', 'switch language', 'other language', 'different language', 'in hindi', 'in tamil', 'in bengali', 'in spanish', 'in french', 'in arabic', 'hindi language'], only: ['language', 'languages', 'hindi', 'tamil', 'telugu', 'marathi', 'bengali', 'urdu', 'arabic', 'spanish', 'french', 'german'] },
  { name: 'Back up or restore your work', label: 'Storage', href: 'storage-manager/?storage=1', act: 'storage', desc: 'Save every design in one file, or bring one back',
    words: ['restore backup', 'restore my', 'restore design', 'restore a backup', 'back up my', 'back up design', 'back up all', 'back up everything', 'backup', 'import backup', 'export all design', 'move to new phone', 'move to another device', 'transfer design'], only: ['back up', 'restore'], not: ['photo', 'picture', 'image'] },
  { name: 'Free up space', label: 'Storage', href: 'storage-manager/?storage=1', act: 'storage', desc: 'See what JustEdit keeps on this device and clear what you do not need',
    words: ['free up space', 'free space', 'clear storage', 'clear cache', 'storage full', 'delete my data', 'clear data', 'clear my data', 'delete all data', 'out of space'], only: ['storage', 'space', 'cache'] },
  { name: 'Report a problem', label: 'Help', href: 'https://github.com/withevergrow/justedit/discussions', desc: 'Tell us on our public GitHub page. Posting needs a free GitHub account.',
    words: ['report a bug', 'report bug', 'report a problem', 'report problem', 'report an issue', 'report issue', 'something is wrong', 'not working', 'send feedback', 'give feedback', 'suggest a feature', 'feature request', 'contact us', 'contact you', 'contact support', 'customer care', 'customer support', 'share an idea'], only: ['bug', 'bugs', 'contact', 'feedback', 'support', 'complaint'] },
  { name: 'Help and guides', label: 'Help', href: 'help/', desc: 'Short guides with pictures for every tool', words: ['help centre', 'help center', 'how to use', 'user guide', 'user manual'], only: ['help', 'guide', 'tutorial', 'help me', 'faq'] },
  { name: 'Business letter', label: 'PDF Studio', href: 'pdf-studio/?panel=documents&kind=letter', desc: 'Write a letter on your letterhead and save it as a PDF',
    words: ['cover letter', 'offer letter', 'experience letter', 'write a letter', 'write letter', 'business letter', 'official letter', 'formal letter', 'resignation letter', 'appointment letter', 'relieving letter', 'joining letter', 'letter format', 'letter writing', 'make a letter', 'application letter', 'leave letter'], only: ['letter'] },
  { name: 'Flatten a PDF', label: 'PDF Studio', href: 'pdf-studio/?panel=convert', desc: 'Open it, go to Convert and turn on Flatten annotations and forms',
    words: ['flatten pdf', 'pdf flatten', 'flatten a pdf', 'flatten form', 'flatten my pdf', 'flatten annotation'] },
  { name: 'Trace a picture into a vector', label: 'Design Studio', href: 'studio/?tool=trace', desc: 'Turn a logo or drawing into shapes you can recolour, and save it as SVG',
    words: ['png to svg', 'jpg to svg', 'jpeg to svg', 'image to svg', 'photo to svg', 'picture to svg', 'logo to svg', 'image to vector', 'png to vector', 'jpg to vector', 'photo to vector', 'vectorize', 'vectorise', 'trace image', 'trace a photo', 'trace photo', 'image trace'] },
  { name: 'Make a GIF or video', label: 'Guide', href: 'help/animate-a-design/', desc: 'Animate a design, then save it as a GIF or a video',
    words: ['gif maker', 'make a gif', 'make gif', 'create gif', 'animated gif', 'photo to gif', 'image to gif', 'jpg to gif', 'png to gif', 'images to gif', 'photos to video', 'photo to video', 'image to video', 'slideshow video'], only: ['gif', 'animation', 'animate'] }
];
/* Jobs JustEdit does not do: one honest line and the nearest help. Take a row out when the feature lands. */
const NOT_YET = [
  { id: 'psd', words: ['psd', 'photoshop file', 'ai file', 'illustrator file', 'indesign', 'figma file', 'coreldraw', 'cdr file'], say: 'We cannot open Photoshop, Illustrator or CorelDRAW files yet. Save yours as PNG and open that.', name: 'Open a photo', href: 'studio/?tool=photos' },
  { id: 'translate', words: ['translate', 'translator', 'translation'], say: 'We cannot translate files yet. You can turn a PDF into plain text and paste that into a translator you trust.', name: 'Turn a PDF into text', href: 'convert-pdf/?to=text' },
  { id: 'voice', words: ['voice', 'voiceover', 'text to speech', 'speech to text', 'audio', 'mp3', 'read aloud'], say: 'We do not work with sound or voice.', name: 'See every tool', href: 'tools/' },
  { id: 'whiteboard', words: ['whiteboard', 'white board', 'mind map', 'mindmap', 'flowchart', 'flow chart', 'sticky note'], say: 'We do not have a shared whiteboard yet. You can draw and place shapes on a blank page.', name: 'Draw on a blank page', href: 'studio/?new=1920x1080' },
  { id: 'video', words: ['video editor', 'edit video', 'edit a video', 'trim video', 'cut video', 'merge video', 'compress video', 'mp4', 'movie maker', 'video to gif', 'video compressor', 'screen recorder'], say: 'We cannot edit videos yet. You can animate a design and save it as a video.', name: 'Animate a design', href: 'help/animate-a-design/' },
  { id: 'expand', words: ['uncrop', 'un crop', 'expand photo', 'expand image', 'expand picture', 'extend photo', 'extend image', 'extend background', 'expand background', 'outpaint', 'generative fill', 'generative expand', 'magic expand'], say: 'We cannot invent more picture around a photo yet. You can fit the whole photo on a larger page.', name: 'Fit a photo to a size', href: 'image-resizer/' },
  { id: 'makepic', words: ['ai image generator', 'ai image', 'ai picture', 'generate image', 'generate a picture', 'generate picture', 'image generator', 'text to image', 'ai art', 'ai photo generator', 'ai logo'], say: 'We do not make pictures from words. You can pick a free photo or start from a design.', name: 'Find free photos', href: 'studio/?tool=free-photos' },
  { id: 'croppdf', words: ['crop pdf', 'crop a pdf', 'pdf crop', 'crop my pdf', 'crop pdf page', 'trim pdf', 'pdf margin'], say: 'We cannot trim PDF pages yet. Turn the page into a picture, then crop that.', name: 'Turn a PDF into pictures', href: 'pdf-to-jpg/' },
  { id: 'repairpdf', words: ['repair pdf', 'fix pdf', 'corrupt pdf', 'corrupted pdf', 'damaged pdf', 'pdf repair', 'broken pdf', 'recover pdf'], say: 'We do not have a repair tool. Small faults often go away when the file is opened and saved again.', name: 'Open it in PDF Studio', href: 'pdf-studio/' },
  { id: 'phototoword', words: ['jpg to word', 'jpeg to word', 'png to word', 'photo to word', 'image to word', 'picture to word', 'jpg to excel', 'image to excel', 'photo to excel', 'picture to excel', 'png to excel'], say: 'We cannot turn a photo straight into Word or Excel yet. You can read the words in it and copy them.', name: 'Read the words in a photo', href: 'searchable-pdf/' },
  { id: 'barcode', words: ['barcode', 'bar code', 'ean code', 'upc code'], say: 'We make QR codes, not striped shop barcodes.', name: 'Make a QR code', href: 'qr-code-maker/' },
  { id: 'emailsig', words: ['email signature', 'mail signature', 'signature for email', 'gmail signature'], say: 'We do not have an email signature maker yet. A small name banner saved as PNG works in most mail apps.', name: 'Make a 600 by 200 banner', href: 'studio/?new=600x200' },
  { id: 'free', words: ['is it free', 'is this free', 'paid plan', 'paid version', 'subscription', 'how much does it cost'], only: ['pricing', 'premium', 'cost', 'free', 'pro plan', 'price'], say: 'JustEdit is free. There is no paid plan and no account.', name: 'See every tool', href: 'tools/' },
  { id: 'sendfile', words: ['fax', 'cloud storage', 'share folder', 'google drive', 'dropbox'], say: 'We do not store or send your files. They stay on your device.', name: 'How privacy works here', href: 'privacy-proof/' }
];
const FORMAT = 'jpg|jpeg|png|webp|avif|heic|pdf|word|excel|ppt|powerpoint|csv|text|image|images|html';
const CONVERT_RE = new RegExp('^(' + FORMAT + ')-to-(' + FORMAT + ')/$');

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function clean(s) { return String(s || '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|’/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }

/* Every folder with an index.html, as "folder/" or "folder/sub/". */
function pageFolders() {
  const out = [];
  (function walk(dir, depth) {
    for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      const rel = (dir ? dir + '/' : '') + d.name;
      if (NOT_APPS.test(rel + '/')) continue;
      if (fs.existsSync(path.join(ROOT, rel, 'index.html'))) out.push(rel + '/');
      if (depth < 2) walk(rel, depth + 1);
    }
  })('', 0);
  return out.sort();
}

/* Title and description from the page itself, for pages site.json and build.js do not describe. */
function fromPage(url) {
  const t = read(url + 'index.html');
  const title = clean((/<title>([^<]*)<\/title>/.exec(t) || [])[1]).replace(/\s*[|·—-]\s*JustEdit\s*$/i, '');
  const h1 = clean((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(t) || [])[1]);
  const desc = clean((/<meta name="description" content="([^"]*)"/.exec(t) || [])[1]);
  const name = title.split(/:\s| — | – /)[0] || h1 || url;
  return { name, desc: desc.replace(/^(.{0,90}[^ ]*).*$/, '$1').replace(/[,.;:]?$/, ''), note: title };
}

function build() {
  const site = require('./build-pages.js').load();
  const B = require('./build.js');
  const makers = JSON.parse(read('assets/data/makers-index.json'));
  const search = JSON.parse(read('assets/data/search.json'));
  const picOf = new Map(search.filter((p) => p[4]).map((p) => [p[1], p[4]]));

  /* Which category hub lists an entry (site.json sections), by entry id. */
  const inHub = new Map();
  for (const hub of ['expert', 'privacy-tools', 'ai-agents', 'pdf', 'tools', 'photo']) {
    const h = site.byId.get(hub);
    (h && h.sections || []).forEach((s) => (s.items || []).forEach((id) => { if (!inHub.has(id)) inHub.set(id, hub); }));
  }
  const byUrl = new Map();
  for (const e of site.byId.values()) {
    if (!site.visible(e)) continue;
    const u = e.url || (e.kind === 'tool' && e.launch && /^[a-z0-9-]+\/$/.test(e.launch) ? e.launch : '');
    if (u && !byUrl.has(u)) byUrl.set(u, e);
  }
  const hubUrls = new Set(site.hubs.map((h) => h.url));
  const comparisons = new Set(site.comparisons.map((c) => c.url));
  const toolCat = new Map(B.TOOLS.map((t) => [t.slug + '/', t.cat]));

  const apps = new Map();   /* href -> app */
  function add(href, name, desc, keys, extra) {
    if (apps.has(href)) return apps.get(href);
    const a = Object.assign({ href, name: clean(name), desc: clean(desc), k: Array.from(new Set(clean(keys).toLowerCase().split(/\s+/).filter(Boolean))).join(' ') }, extra || {});
    apps.set(href, a);
    return a;
  }

  /* 1. Every page in the repo. */
  for (const url of pageFolders()) {
    if (hubUrls.has(url) || comparisons.has(url)) continue;   /* hubs: "Browse by need"; comparisons: guides in search */
    const e = byUrl.get(url);
    const tool = B.TOOLS.find((t) => t.slug + '/' === url);
    const own = !e && !tool ? fromPage(url) : null;
    const name = e ? e.title : tool ? tool.name : own.name;
    const desc = e ? e.tagline : tool ? tool.desc : own.desc;
    const keys = [url.replace(/[/-]+/g, ' '), e && (e.keywords || []).join(' '), e && e.eyebrow, own && own.note, EXTRA_KEYS[url]].filter(Boolean).join(' ');
    add(url, name, desc, keys, { entry: e, launch: e && e.launch, tcat: toolCat.get(url) });
  }
  /* The Gradient maker: its own page once there is one, else the studio's gradient backgrounds (see GRADIENT). */
  if (GRADIENT !== 'gradient-maker/') add(GRADIENT, 'Gradient maker', 'Linear, radial and mesh gradients for backgrounds and wallpapers', 'gradient maker generator ombre mesh linear radial background wallpaper colour blend fade', { launch: GRADIENT });
  else if (apps.has(GRADIENT)) { const g = apps.get(GRADIENT); g.k = Array.from(new Set((g.k + ' gradient maker generator ombre mesh linear radial background wallpaper colour blend fade').split(/\s+/))).join(' '); }
  /* 2. Studio deep links: the studio tools and every quick maker, unless a page already opens it. */
  /* Pages that gather several makers or tools open one of them, but do not stand in for it. */
  const COLLECTIONS = new Set(['printables/', 'quick-makers/', 'photo-editor/', 'pdf-editor/', 'design-templates/', 'social-media-templates/']);
  const launched = new Set([...apps.values()].filter((a) => !COLLECTIONS.has(a.href)).map((a) => a.launch).filter(Boolean));
  for (const e of site.byId.values()) {
    if (e.kind !== 'tool' || !site.visible(e) || !e.launch || !/^(studio|pdf-studio)\/\?/.test(e.launch)) continue;
    if (launched.has(e.launch)) continue;
    add(e.launch, e.title, e.tagline, (e.keywords || []).join(' ') + ' ' + (e.eyebrow || ''), { entry: e, launch: e.launch });
    launched.add(e.launch);
  }
  /* The studio tools the header search always listed (assets/js/app.js TOOLS): blur, collage, text and the rest. */
  const appjs = read('assets/js/app.js');
  const list = appjs.slice(appjs.indexOf('var TOOLS = ['), appjs.indexOf('];', appjs.indexOf('var TOOLS = [')));
  for (const m of list.matchAll(/\['([^']+)', '((?:studio|pdf-studio)\/\?[^']+)', '([^']*)'\]/g)) {
    if (launched.has(m[2])) continue;
    add(m[2], m[1], m[3], m[1] + ' ' + m[2].replace(/^.*=/, ''), { launch: m[2] });
    launched.add(m[2]);
  }
  for (const m of makers) {
    const launch = 'studio/?make=' + m.id;
    const page = [...apps.values()].find((a) => a.launch === launch && !COLLECTIONS.has(a.href));
    const keys = (m.keywords || []).join(' ') + ' ' + m.name + ' ' + (m.category || '') + ' maker';
    if (page) { page.k = Array.from(new Set((page.k + ' ' + clean(keys).toLowerCase()).split(/\s+/))).join(' '); page.maker = m.id; continue; }
    add(launch, m.name, m.summary, keys, { maker: m.id, launch });
  }

  /* 3. One category each. */
  function catOf(a) {
    if (STUDIOS.includes(a.href)) return null;
    if (PLACE[a.href]) return PLACE[a.href];
    const id = a.entry && a.entry.id, hub = inHub.get(id) || inHub.get('tool:' + a.href.replace(/\/$/, ''));
    if (a.maker || /^studio\/\?make=/.test(a.launch || '') || /-(maker|generator|format)\/$/.test(a.href) && !a.tcat && !/pdf/.test(a.href)) return 'makers';
    if (CONVERT_RE.test(a.href)) return 'convert';
    if (hub === 'expert') return 'expert';
    if (hub === 'privacy-tools') return 'privacy';
    if (hub === 'ai-agents') return 'agents';
    if (/^recipes\//.test(a.href)) return 'recipes';
    if (a.tcat === 'pdf' || hub === 'pdf' || /pdf/.test(a.href)) return 'pdf';
    if (a.tcat === 'image' || hub === 'tools' || /^studio\/\?tool=/.test(a.href)) return 'photo-tools';
    if (a.tcat === 'text' || a.tcat === 'dev') return 'text';
    if (hub === 'photo') return 'design';
    return 'more';
  }
  const cats = CATS.map((c) => ({ id: c.id, name: c.name, icon: c.icon, href: c.href, desc: c.desc, k: c.k, items: [] }));
  const solo = [];
  /* A picture for every card: the page list's own, else a quick maker's sample, else a card drawn for that address
     (assets/photos/pages/card/<address with / as ->.webp, scripts/gen-media/card-pics.js). */
  const ownPic = (href) => {
    const mk = /[?&]make=([\w-]+)/.exec(href); if (mk && fs.existsSync(path.join(ROOT, 'assets/img/makers/' + mk[1] + '.webp'))) return 'assets/img/makers/' + mk[1] + '.webp';
    const card = 'assets/photos/pages/card/' + href.replace(/[?#].*$/, '').replace(/\/$/, '').replace(/\//g, '-') + '.webp';
    return !/[?#]/.test(href) && fs.existsSync(path.join(ROOT, card)) ? card : '';
  };
  const tuple = (a) => { const t = [a.name, a.href, a.desc, a.k]; const pic = picOf.get(a.href) || ownPic(a.href) || (a.href === GRADIENT && fs.existsSync(path.join(ROOT, GRADIENT_PIC)) ? GRADIENT_PIC : ''); if (pic) t.push(pic); return t; };
  for (const a of apps.values()) {
    const c = catOf(a);
    if (c === null) { solo.push(tuple(a)); continue; }
    const cat = cats.find((x) => x.id === c);
    if (!cat) throw new Error('build-apps: unknown category ' + c + ' for ' + a.href);
    if (cat.href === a.href) { cat.k += ' ' + a.k; continue; }   /* the category's own page is its header link, not a row */
    cat.items.push(tuple(a));
  }
  cats.forEach((c) => {
    c.items.sort((x, y) => x[0].localeCompare(y[0]));
    c.k = Array.from(new Set(c.k.split(/\s+/))).join(' ');
  });
  solo.sort((x, y) => STUDIOS.indexOf(x[1]) - STUDIOS.indexOf(y[1]));
  const hubs = site.hubs.map((h) => [h.title, h.url, h.tagline, (h.keywords || []).join(' ') + ' ' + h.id.replace(/-/g, ' ')]);
  const guides = site.comparisons.map((c) => [c.title, c.url, c.tagline, (c.keywords || []).join(' ')]);
  /* The help guides (scripts/help/content): their own group in search, never mixed into the app categories. The sixth
     field is the guide's area, shown as its label. */
  for (const g of require('./build-help.js').load().articles) {
    guides.push([g.title, 'help/' + g.slug + '/', g.summary.replace(/\s+/g, ' '), (g.keywords || []).join(' ') + ' ' + g.area.title + ' ' + g.slug.replace(/-/g, ' '), '', g.area.title]);
  }
  /* "Compress PDF to 100 KB" and its sisters: search shows the main tool once and names the sizes beside it. */
  const fold = {}, have = new Set(cats.flatMap((c) => c.items.map((t) => t[1])));
  /* Every guide's preview in search: its first picture and "4 min · 5 steps" (the seventh field). */
  const articles = new Map(require('./build-help.js').load().articles.map((g) => ['help/' + g.slug + '/', g]));
  guides.forEach((t) => {
    const g = articles.get(t[1]);
    if (!g) return;
    const pic = guidePic(g), steps = (g.steps || []).length;
    t[4] = pic || '';
    t[6] = [g.time, steps > 1 ? steps + ' steps' : ''].filter(Boolean).join(' · ');
  });
  for (const h of have) {
    const m = /^(.+)-to-\d+(?:kb|mb)\/$/.exec(h);
    if (!m) continue;
    const parent = have.has(m[1] + '/') ? m[1] + '/' : FOLD_PARENT[m[1] + '/'];
    if (parent && have.has(parent)) fold[h] = parent;
  }
  return { $comment: 'Generated by scripts/build-apps.js. Do not edit by hand.', v: 1, solo, cats: cats.filter((c) => c.items.length), hubs, guides, fold, words: WORDS, features: expertFeatures(), patterns: patternRows(), pins: PINS, leads: LEADS, direct: DIRECT, notyet: NOT_YET };
}

/* ---------- Pattern types: "gingham", "polka dots", "leopard" open that pattern in the Pattern studio ----------
   The names and search words are the studio's own (assets/js/le-pattern-tiles.js and the icon patterns of
   assets/data/pattern-sets.json), so a pattern added there is found without a change here. Each row:
   [name, 'pattern-maker/studio/?pattern=<id>', one line, search words, picture, 'Patterns']. */
function patternRows() {
  const T = require('../assets/js/le-pattern-tiles.js'), P = JSON.parse(read('assets/data/pattern-sets.json'));
  const pic = (dir, id) => { const f = 'assets/img/previews/' + dir + '/' + id + '.webp'; return fs.existsSync(path.join(ROOT, f)) ? f : ''; };
  const SAY = { polka: 'Polka dot', checker: 'Checkerboard', hex: 'Honeycomb' };   /* the name people search by, where the studio's is shorter */
  const row = (id, name, line, words, p) => [(SAY[id] || name) + ' pattern', 'pattern-maker/studio/?pattern=' + id, line, clean(words + ' seamless repeat').toLowerCase(), p, 'Patterns'];
  const set = new Map(P.sets.map((s) => [s.id, s]));
  return T.geo.map((g) => row(g.id, g.name, 'A geometric pattern in any two colours', g.words, pic('patterntiles', g.id)))
    .concat(T.shapes.map((s) => row(s.id, s.name, 'A tile pattern you can recolour and rearrange', s.words + ' ' + T.familyOf(s.family).words, pic('patterntiles', s.id))))
    .concat(P.gallery.map((g) => row(g.id, g.name, 'Made from icons you can swap: ' + set.get(g.set).name.toLowerCase(), 'icon icons ' + set.get(g.set).terms.join(' '), pic('patterns', g.id))));
}

/* A guide's first picture: its video poster, else the first step or section picture (as the help centre's cards). */
function guidePic(g) {
  if (g.videoM && g.videoM.ok) return g.videoM.pic;
  for (const s of g.steps || []) if (s.shotM && s.shotM.ok) return s.shotM.pic;
  for (const s of g.sections || []) { if (s.videoM && s.videoM.ok) return s.videoM.pic; if (s.shotM && s.shotM.ok) return s.shotM.pic; }
  return '';
}

/* ---------- Expert mode features: search results that open Expert with that tool, panel or effect ----------
   assets/data/expert-features.json lists the tools, panels and develop pages, with plain words; every registered effect
   (assets/js/fx) is added after them, so a new effect is found without anyone listing it. Each row:
   [name, 'studio/?mode=expert&<link>', one line, search words, picture, section]. */
const XP_PIC = { Light: 'colour-grading', Curves: 'colour-grading', Colour: 'colour-grading', 'Colour mixer': 'colour-grading', 'Colour grading': 'colour-grading',
  Optics: 'creative-effects', Effects: 'creative-effects', 'Shadows & reflections': 'product-shadows', Compositing: 'compositing', Geometry: 'compositing',
  Retouch: 'portrait-retouching', Relight: 'relight', Detail: 'expert' };
function fxCatalog() {
  /* The effect files only register definitions when they load; run them in an empty sandbox and read the registry. */
  const vm = require('vm');
  const ctx = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Uint16Array, Int32Array, Uint32Array, Array, Object, Promise, Map, Set, WeakMap, setTimeout, clearTimeout, navigator: { userAgent: 'node' } };
  ctx.window = ctx.self = ctx.globalThis = ctx; ctx.LE = {};
  vm.createContext(ctx);
  const dir = path.join(ROOT, 'assets/js/fx');
  const files = ['le-fx.js'].concat(fs.readdirSync(dir).filter((f) => /\.js$/.test(f) && f !== 'le-fx.js').sort());
  for (const f of files) { try { vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f, timeout: 2000 }); } catch (e) { /* a browser-only line at the end of a file */ } }
  const FX = ctx.LE.fx;
  return FX && FX.describe ? FX.describe().filter((d) => d && d.id && d.name) : [];
}
function linkEntries() {
  const file = path.join(ROOT, 'assets', 'js', 'expert', 'links.js');
  if (!fs.existsSync(file)) return [];
  const vm = require('vm');
  const sb = { console: { log() {}, warn() {}, error() {} } };
  /* Expert's own calls (X.on, X.def...) answer with nothing: only the list is read. */
  const X = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}) });
  sb.window = sb; sb.LE = { expert: X };
  try { vm.runInNewContext(fs.readFileSync(file, 'utf8'), sb, { filename: 'links.js' }); } catch (e) { /* entries read below if they were set */ }
  const L = sb.LE.expert.links;
  return L && Array.isArray(L.entries) ? L.entries : [];
}
/* An effect's summary as one plain line: the first clause, without asides in brackets. */
function fxLine(t) {
  let x = String(t || '').replace(/\s*\([^)]*\)/g, '').split(/[.:;]\s/)[0].replace(/[.:;]$/, '').trim();
  if (x.length > 90) x = x.slice(0, 90).replace(/[\s,]+\S*$/, '') + '…';
  return x || 'An effect in Expert mode';
}
function expertFeatures() {
  const src = JSON.parse(read('assets/data/expert-features.json')).features || [];
  const href = (link) => 'studio/?mode=expert' + (link ? '&' + link : '');
  const picOf = (section) => 'assets/photos/pages/card/' + (XP_PIC[section] || 'expert') + '.webp';
  const out = [], listed = new Set();
  for (const f of src) {
    const m = /(?:^|&)add=([\w-]+)/.exec(f.link || '');
    if (m) listed.add(m[1]);
    out.push([f.name, href(f.link), f.desc, clean(f.words + ' expert mode').toLowerCase(), f.pic || picOf(f.section), f.section || 'Expert mode']);
  }
  /* Entries Expert lists itself (assets/js/expert/links.js: LE.expert.links.entries, { id, name, about, keywords, url }),
     so a feature added to Expert is found without a change here. */
  for (const e of linkEntries()) {
    const m = /[?&]add=([\w-]+)/.exec(e.url || '');
    const id = m ? m[1] : e.id;
    if (!e.name || !e.url || listed.has(id)) continue;
    listed.add(id);
    const link = String(e.url).replace(/^[^?]*\?/, '').replace(/(^|&)mode=expert(&|$)/, '$1').replace(/^&|&$/g, '');
    out.push([e.name, href(link), e.about || 'Add it to a photo in Expert mode', clean([].concat(e.keywords || []).concat([String(e.id || '').replace(/-/g, ' '), 'expert mode']).join(' ')).toLowerCase(), picOf(e.section), e.section || 'Expert mode']);
  }
  const named = new Set(out.map((t) => t[0].toLowerCase()));
  for (const d of fxCatalog()) {
    if (listed.has(d.id) || named.has(d.name.toLowerCase())) continue;   /* one row per name: the curated one wins */
    listed.add(d.id);
    const section = d.section || 'Expert mode';
    out.push([d.name, href('add=' + d.id), fxLine(d.summary), clean([d.id.replace(/-/g, ' '), d.group, section, 'effect expert mode'].join(' ')).toLowerCase(), picOf(section), section]);
  }
  return out;
}

/* Size pages whose main tool has another name. */
const FOLD_PARENT = { 'compress-image/': 'image-compressor/' };

/* Search words a page's own text does not hold: what people type for the job the page does. */
const EXTRA_KEYS = { 'image-converter/': 'heic heif iphone photo apple photo heic to jpg convert heic' };

/* ---------- Everyday words → what the app is called (the search's synonym table) ----------
   Each row is a group of phrases that mean the same job. When a query holds one of them, any phrase of the group may match.
   Keep phrases lowercase, singular where it matters little (the search strips plurals), and plain. */
const WORDS = [
  ['remove background', 'background remover', 'cut out', 'cutout', 'erase background', 'delete background', 'transparent background', 'no background', 'bg remover', 'remove bg', 'clear background', 'white background', 'isolate subject'],
  ['compress', 'shrink', 'make smaller', 'smaller', 'reduce size', 'reduce file size', 'file size', 'reduce', 'lighter', 'squash', 'minimize', 'optimise', 'optimize', 'decrease size', 'less mb', 'kb'],
  ['resize', 'change size', 'scale', 'dimensions', 'pixel size', 'enlarge', 'make bigger', 'bigger', 'smaller dimensions'],
  ['upscale', 'enlarge', 'make bigger', 'increase resolution', 'higher resolution', 'enhance', 'improve quality', 'hd', 'sharpen'],
  ['enhance photo', 'photo enhancer', 'fix blurry photo', 'unblur', 'deblur', 'restore old photo', 'old photo', 'denoise', 'remove grain', 'clear photo', 'fix dark photo', 'improve photo'],
  ['object remover', 'remove object', 'erase object', 'remove person', 'remove people', 'magic eraser', 'remove unwanted', 'photo cleanup', 'remove from photo', 'photobomb'],
  ['merge', 'join', 'combine', 'put together', 'append', 'stitch', 'one file', 'concatenate'],
  ['split', 'separate', 'extract pages', 'break apart', 'cut pdf', 'divide', 'take pages out'],
  ['organize', 'reorder', 'rearrange', 'sort pages', 'move pages', 'delete pages', 'remove pages', 'page order'],
  ['rotate', 'turn', 'flip', 'mirror', 'upside down', 'sideways', 'straighten'],
  ['crop', 'trim', 'cut edges', 'cut photo', 'frame photo'],
  ['watermark', 'stamp', 'mark as confidential', 'draft stamp', 'logo on photo'],
  ['sign', 'signature', 'e sign', 'esign', 'autograph', 'initial'],
  ['edit pdf', 'pdf editor', 'change pdf', 'write on pdf', 'type on pdf', 'annotate', 'fill in pdf', 'add text to pdf'],
  ['fill form', 'fillable', 'form filler', 'fill pdf', 'application form', 'saved details', 'autofill'],
  ['redact', 'blur face', 'hide face', 'pixelate', 'black out', 'censor', 'blur text', 'hide text', 'cover up', 'anonymise', 'anonymize',
   'hide', 'blackout', 'blur out', 'aadhaar', 'aadhar', 'adhaar', 'aadhaar number', 'aadhar number', 'aadhaar card number', 'pan number', 'pan card', 'pan card number', 'hide pan', 'card number', 'account number', 'private details', 'personal details'],
  ['blur', 'soften', 'blurry', 'bokeh', 'out of focus'],
  ['metadata', 'exif', 'location data', 'gps', 'camera info', 'hidden data'],
  ['photo privacy', 'remove location', 'strip exif', 'remove metadata', 'privacy check'],
  ['convert', 'converter', 'change format', 'turn into', 'save as', 'export as', 'transform'],
  ['jpg', 'jpeg', 'jfif'],
  ['png', 'transparent png'],
  ['word', 'docx', 'doc', 'ms word', 'microsoft word'],
  ['excel', 'xlsx', 'xls', 'spreadsheet', 'sheet', 'csv'],
  ['powerpoint', 'ppt', 'pptx', 'slides', 'presentation', 'deck'],
  ['image', 'photo', 'picture', 'pic', 'img', 'pics', 'selfie', 'snapshot'],
  ['pdf', 'pdfs', 'acrobat', 'document'],
  ['scan', 'scanner', 'camera scan', 'photograph document', 'scan document', 'cam scanner'],
  ['ocr', 'searchable', 'text recognition', 'read text', 'copy text from image', 'extract text'],
  ['collage', 'photo grid', 'grid', 'moodboard', 'mood board', 'scrapbook', 'photo montage', 'combine photos'],
  ['meme', 'funny caption', 'caption', 'joke picture'],
  ['text on photo', 'add text', 'write on photo', 'type on photo', 'caption photo', 'words on picture', 'quote on photo',
   'text on a photo', 'text on my photo', 'text on picture', 'text on a picture', 'words on a photo', 'words on photo', 'words on a picture', 'write on a photo', 'write on my photo', 'write on picture', 'text to photo', 'text on image', 'name on photo'],
  ['fit instagram', 'fit for instagram', 'resize for instagram', 'instagram size', 'instagram photo size', 'right size', 'social media size', 'fit whatsapp', 'fit facebook', 'whatsapp status size'],
  ['too big', 'too large', 'file too big', 'photo too big', 'file too large', 'too heavy'],
  ['two photo together', 'photo together', 'picture together', 'join photo', 'combine picture', 'photo side by side'],
  ['free photo', 'free picture', 'free image', 'stock photo', 'stock image', 'free stock photo'],
  ['greeting card', 'birthday card', 'card', 'anniversary card', 'thank you card', 'christmas card', 'diwali card', 'eid card', 'get well card', 'wishes'],
  ['invitation', 'invite', 'invitations', 'party invite', 'birthday invitation', 'wedding invitation', 'shadi card', 'save the date', 'rsvp'],
  ['resume', 'cv', 'curriculum vitae', 'biodata', 'job application', 'resume builder', 'resume maker'],
  ['certificate', 'award', 'diploma', 'certificate of completion', 'achievement'],
  ['business card', 'visiting card', 'contact card', 'name card'],
  ['logo', 'brand', 'branding', 'brand kit', 'shapes', 'icon', 'emblem', 'monogram', 'favicon', 'logo maker'],
  ['shapes', 'svg', 'shape maker', 'shape generator', 'vector', 'blob', 'geometric', 'squircle', 'spiral', 'bauhaus'],
  ['chart', 'graph', 'bar chart', 'pie chart', 'infographic', 'diagram', 'plot', 'data visualisation'],
  ['qr', 'qr code', 'barcode', 'scan code', 'qrcode'],
  ['invoice', 'bill', 'receipt', 'gst', 'tax invoice', 'billing', 'quotation', 'estimate'],
  ['payslip', 'salary slip', 'pay slip', 'salary', 'wage slip'],
  ['passport photo', 'passport size', 'id photo', 'visa photo', 'passport picture', 'pan card photo', 'id picture'],
  ['flyer', 'poster', 'leaflet', 'pamphlet', 'notice', 'banner', 'brochure'],
  ['menu', 'restaurant menu', 'cafe menu', 'food menu', 'price list'],
  ['thumbnail', 'youtube thumbnail', 'video cover'],
  ['social media', 'instagram', 'insta', 'facebook', 'whatsapp', 'linkedin', 'twitter', 'tiktok', 'youtube', 'pinterest', 'story', 'post', 'reel'],
  ['filter', 'filters', 'effect', 'effects', 'look', 'preset', 'vintage', 'black and white', 'grayscale', 'sepia', 'brightness', 'contrast'],
  ['retouch', 'remove spots', 'remove pimples', 'smooth skin', 'beauty', 'portrait', 'blemish', 'face edit', 'airbrush'],
  ['colour', 'color', 'palette', 'hex', 'rgb', 'colour picker', 'color picker', 'eyedropper', 'pick colour'],
  ['font', 'fonts', 'typeface', 'typography', 'lettering'],
  ['password', 'passcode', 'strong password', 'random password', 'secure password'],
  ['protect', 'lock', 'encrypt', 'password protect', 'secure pdf'],
  ['word count', 'count words', 'character count', 'letters count', 'how many words'],
  ['compare', 'difference', 'diff', 'what changed', 'spot changes', 'before and after'],
  ['page numbers', 'number pages', 'numbering', 'bates'],
  ['template', 'templates', 'design', 'layout', 'ready made'],
  ['ticket', 'event ticket', 'pass', 'entry pass', 'raffle'],
  ['voucher', 'gift card', 'coupon', 'gift certificate'],
  ['badge', 'id card', 'id badge', 'lanyard', 'name tag', 'employee card'],
  ['letterhead', 'letter head', 'letter pad', 'letterpad', 'company letter', 'stationery'],
  ['calendar', 'planner', 'schedule', 'timetable'],
  ['label', 'labels', 'tag', 'tags', 'sticker', 'stickers', 'gift tag'],
  ['photo booth', 'photobooth', 'photo strip'],
  ['mockup', 'mock up', 'mock-up', 'device mockup', 'laptop mockup', 'phone mockup', 'screenshot in a phone', 'device frame', 'poster mockup', 'show on a laptop'],
  ['edit photo', 'photo editor', 'image editor', 'edit picture', 'edit image', 'fix photo', 'enhance photo'],
  ['many photos', 'batch', 'bulk', 'all at once', 'multiple photos', 'many files'],
  ['raw', 'dng', 'cr2', 'nef', 'arw', 'develop'],
  ['units', 'unit converter', 'convert units', 'cm to inch', 'kg to lb', 'celsius', 'measurement'],
  ['json', 'format json', 'pretty print', 'beautify json'],
  ['install', 'offline', 'app', 'download app', 'add to home screen'],
  ['dark mode', 'theme', 'themes', 'night mode', 'appearance'],
  ['storage', 'space', 'clear data', 'free space', 'disk'],
  /* Backgrounds, gradients, patterns and shapes: every word for a backdrop reaches the makers that draw one. */
  ['background', 'backdrop', 'wallpaper', 'bg', 'background design', 'background image', 'page background', 'cover background', 'banner background', 'phone wallpaper', 'desktop wallpaper'],
  ['gradient', 'ombre', 'colour fade', 'color fade', 'fade', 'colour blend', 'color blend', 'colour gradient', 'mesh gradient', 'linear gradient', 'radial gradient', 'grainy gradient', 'aurora', 'gradient background'],
  ['pattern', 'texture', 'seamless pattern', 'repeat pattern', 'repeating pattern', 'tile pattern', 'pattern maker', 'pattern generator', 'motif', 'wrapping paper', 'paper texture', 'fabric texture'],
  ['abstract', 'blob', 'blobs', 'wave', 'waves', 'squiggle', 'organic shape', 'geometric shape', 'abstract shape', 'abstract art'],
  /* Expert mode: the words photographers use, and the plain words for the same job. */
  ['curves', 'tone curve', 's curve'],
  ['levels', 'black point', 'white point'],
  ['white balance', 'colour temperature', 'color temperature', 'warm up', 'cool down', 'colour cast', 'color cast', 'too yellow', 'too blue', 'wb'],
  ['mask', 'masking', 'selective edit', 'local adjustment', 'select subject', 'select sky'],
  ['scopes', 'histogram', 'waveform', 'vectorscope', 'rgb parade'],
  ['heal', 'healing brush', 'spot removal', 'remove spots', 'remove blemish', 'clone stamp', 'remove object', 'remove person', 'erase object', 'content aware fill'],
  ['dodge and burn', 'dodge', 'burn', 'brighten part', 'darken part'],
  ['noise reduction', 'denoise', 'grainy photo', 'noisy photo', 'remove noise', 'low light'],
  ['vignette', 'dark corners', 'dark edges'],
  ['lut', 'cube file', 'film look', 'cinematic look', 'colour grade', 'color grade', 'colour grading', 'color grading', 'teal and orange'],
  ['hdr', 'bracket', 'bracketed', 'merge exposures', 'high dynamic range'],
  ['relight', 'lighting', 'add light', 'rim light', 'studio light', 'light direction'],
  ['sharpen', 'sharpness', 'crisp', 'unblur', 'deblur', 'blurry photo'],
  ['expert', 'expert mode', 'professional', 'advanced', 'lightroom', 'photoshop', 'pro editor', 'pro mode']
];

/* Spelling the search treats as the same word. */
/* The app a phrase of the table usually means: it ranks first when it matches the rest of the query too. */
WORDS.prefer = {
  'logo': ['brand-kit/', 'svg-shape-generator/'], 'remove background': ['background-remover/'], 'compress': ['image-compressor/', 'compress-pdf/'],
  'merge': ['merge-pdf/'], 'split': ['split-pdf/'], 'resume': ['resume-maker/', 'resume-builder/'], 'passport photo': ['passport-size-photo-maker/'],
  'redact': ['studio/?tool=redact', 'redact-pdf/'], 'greeting card': ['greeting-card-maker/'], 'edit pdf': ['pdf-editor/', 'pdf-studio/'], 'sign': ['pdf-editor/'],
  'edit photo': ['photo-editor/', 'studio/'], 'flyer': ['flyer-maker/'], 'collage': ['collage-maker/'], 'shapes': ['svg-shape-generator/', 'svg-shape-generator/studio/'], 'mockup': ['mockup-generator/', 'mockup-generator/studio/'], 'chart': ['chart-maker/'],
  'qr': ['qr-code-maker/', 'qr-code-generator/'], 'resize': ['image-resizer/'], 'crop': ['image-cropper/'], 'rotate': ['rotate-flip-image/', 'rotate-pdf/'],
  'watermark': ['watermark-image/', 'watermark-pdf/'], 'invoice': ['invoice-maker/'], 'certificate': ['certificate-maker/'], 'business card': ['business-card-maker/'],
  'invitation': ['invitation-maker/'], 'upscale': ['upscale-image/'], 'sketch': ['photo-to-sketch/'], 'painting': ['photo-to-painting/'], 'cartoon': ['photo-to-cartoon/'], 'enhance photo': ['photo-enhancer/'], 'object remover': ['object-remover/'], 'photo privacy': ['photo-privacy/'], 'metadata': ['photo-privacy/', 'studio/?tool=metadata'],
  'convert': ['convert-to-pdf/', 'convert-pdf/', 'image-converter/'], 'word count': ['word-counter/'], 'password': ['password-generator/'], 'protect': ['password-protect-pdf/'],
  'dark mode': ['themes/'], 'install': ['install/'], 'scan': ['scan-to-pdf/'], 'ocr': ['searchable-pdf/'], 'font': ['font-library/'], 'colour': ['color-picker/'],
  'filter': ['image-filters/'], 'retouch': ['portrait-retouching/'], 'menu': ['menu-maker/'], 'thumbnail': ['thumbnail-maker/'], 'meme': ['studio/?tool=meme'],
  'fit instagram': ['image-resizer/', 'social-media-sizes/'], 'too big': ['image-compressor/', 'compress-pdf/', 'image-resizer/'], 'photo together': ['collage-maker/'],
  'text on photo': ['add-text-to-photo/'], 'many photos': ['batch-edit/'], 'blur': ['photo-backgrounds/', 'studio/?tool=blur'], 'payslip': ['payslip-maker/'],
  'badge': ['id-badge-maker/'], 'ticket': ['ticket-maker/'], 'voucher': ['gift-voucher-maker/'], 'letterhead': ['letterhead-maker/'], 'organize': ['organize-pdf/'],
  'page numbers': ['add-page-numbers/'], 'compare': ['compare-pdfs/', 'text-diff/'], 'units': ['unit-converter/'], 'json': ['json-formatter/'],
  'background': [GRADIENT, 'svg-shape-generator/studio/', 'photo-backgrounds/', 'background-remover/', 'studio/?tool=background'],
  'gradient': [GRADIENT].concat(fs.existsSync(path.join(ROOT, 'gradient-maker', 'studio', 'index.html')) ? ['gradient-maker/studio/'] : []), 'pattern': ['pattern-maker/', 'pattern-maker/studio/', 'svg-shape-generator/studio/'], 'abstract': ['svg-shape-generator/studio/', 'svg-shape-generator/'],
  'curves': ['studio/?mode=expert&add=curves'], 'levels': ['studio/?mode=expert&add=levels'], 'white balance': ['studio/?mode=expert&add=white-balance'],
  'mask': ['studio/?mode=expert&tab=mask'], 'scopes': ['studio/?mode=expert&tab=scopes'], 'heal': ['studio/?mode=expert&tool=heal'],
  'dodge and burn': ['studio/?mode=expert&tool=dodge'], 'noise reduction': ['studio/?mode=expert&add=noise-reduction'], 'vignette': ['studio/?mode=expert&add=vignette'],
  'lut': ['colour-grading/', 'studio/?mode=expert&add=lut'], 'hdr': ['hdr-merge/'], 'relight': ['relight/'], 'sharpen': ['studio/?mode=expert&add=sharpen'], 'expert': ['studio/?mode=expert']
};
/* The second line holds everyday misspellings too far from the word, or too short, for the typo match. */
WORDS.same = { calender: 'calendar', calandar: 'calendar', calander: 'calendar', vising: 'visit', visting: 'visit', visitng: 'visit', bday: 'birthday', xmas: 'christmas', foto: 'photo', fotos: 'photo', pamflet: 'pamphlet', phamplet: 'pamphlet', paystub: 'payslip', paystubs: 'payslip', reciept: 'receipt', recipt: 'receipt', certifcate: 'certificate', shaadi: 'shadi', jpeg: 'jpg', colour: 'color', grey: 'gray', organise: 'organize', optimise: 'optimize', favourite: 'favorite', licence: 'license', licences: 'licenses', centre: 'center', photograph: 'photo', photos: 'photo', pics: 'pic', pdfs: 'pdf',
  compressor: 'compress', compression: 'compress', converter: 'convert', conversion: 'convert', resizer: 'resize', cropper: 'crop', remover: 'remove', rotator: 'rotate', merger: 'merge', splitter: 'split', joiner: 'join', organiser: 'organize', organizer: 'organize' };

function write() {
  const j = build();
  j.same = WORDS.same;
  j.prefer = WORDS.prefer;
  const text = JSON.stringify(j) + '\n';
  const file = path.join(ROOT, OUT);
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (old !== text) fs.writeFileSync(file, text);
  return { changed: old !== text, cats: j.cats.length, items: j.cats.reduce((n, c) => n + c.items.length, 0) + j.solo.length };
}

module.exports = { build, write, OUT, CATS, WORDS, pageFolders };

if (require.main === module) {
  const r = write();
  console.log('Apps: ' + r.items + ' apps in ' + r.cats + ' categories (' + OUT + (r.changed ? ', updated' : ', unchanged') + ')');
}
