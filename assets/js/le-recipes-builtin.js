/* JustEdit: the built-in recipes, as data (docs/FORMAT-WORKFLOW.md). Moved out of le-engine.js so that a page that shows no
   recipe does not download and check them. Fills LE.recipes.builtins; load it after le-engine.js and before
   le-recipes-packs.js (the occasions, which follow these in every list). */
(function () {
  'use strict';
  var R = window.LE && window.LE.recipes;
  if (!R || !R.addBuiltins) return;
  R.addBuiltins(function (recipe, st) {
  return [
    recipe('cinematic-portrait', 'Cinematic Portrait', 'portrait', 'portrait-lifestyle-030', 75, 'Warm skin, cool shadows and a soft vignette, like a film still.', ['portrait', 'cinematic', 'warm'], [
      st('exposure', { value: 0.1 }, 'Exposure', 'Lift the face a little.'),
      st('temperature', { value: 12 }, 'Warmth', 'Shift the light toward gold.'),
      st('contrast', { value: 20 }, 'Contrast', 'Separate light and shadow.'),
      st('split-tone', { shadowHue: 195, shadowAmount: 34, highlightHue: 32, highlightAmount: 22, balance: 0 }, 'Split tone', 'Teal in the shadows, amber in the light.'),
      st('vignette', { amount: 0.38 }, 'Vignette', 'Darken the corners slightly.'),
      st('sharpen', { amount: 18 }, 'Sharpen', 'Bring eyes and hair into focus.')
    ]),
    recipe('soft-wedding', 'Soft Wedding', 'portrait', 'wedding-216', 70, 'Airy, bright and gentle, with soft skin and held whites.', ['wedding', 'soft', 'bright'], [
      st('exposure', { value: 0.14 }, 'Exposure', 'Brighten the room.'),
      st('temperature', { value: 6 }, 'Warmth', 'Keep the light flattering.'),
      st('contrast', { value: -10 }, 'Contrast', 'Soften harsh light.'),
      st('highlights', { value: -14 }, 'Highlights', 'Protect dresses and windows.'),
      st('clarity', { value: -14 }, 'Clarity', 'Smooth skin texture a little.'),
      st('fade', { amount: 10 }, 'Fade', 'A whisper of matte in the blacks.')
    ]),
    recipe('golden-hour', 'Golden Hour', 'portrait', 'wedding-002', 78, 'Sunset warmth, held highlights and a quiet vignette.', ['warm', 'golden', 'sunset'], [
      st('temperature', { value: 24 }, 'Warmth', 'Push the light toward sunset.'),
      st('exposure', { value: 0.06 }, 'Exposure', 'Open the shadows a touch.'),
      st('highlights', { value: -16 }, 'Highlights', 'Hold bright skin and sky.'),
      st('split-tone', { shadowHue: 25, shadowAmount: 10, highlightHue: 40, highlightAmount: 30, balance: 20 }, 'Golden tone', 'Honey in the highlights.'),
      st('vignette', { amount: 0.2 }, 'Vignette', 'Lead the eye inward.')
    ]),
    recipe('soft-skin', 'Soft Skin', 'portrait', 'campaign-beauty-05', 70, 'Flattering, bright and smooth, without the plastic look.', ['portrait', 'beauty', 'soft'], [
      st('exposure', { value: 0.08 }, 'Exposure', 'A brighter face.'),
      st('clarity', { value: -22 }, 'Clarity', 'Soften fine texture, keep edges.'),
      st('highlights', { value: -10 }, 'Highlights', 'Calm shiny spots.'),
      st('vibrance', { value: 8 }, 'Vibrance', 'Healthy colour, not orange.'),
      st('temperature', { value: 4 }, 'Warmth', 'A touch of warmth.')
    ]),
    recipe('crisp-headshot', 'Crisp Headshot', 'portrait', 'portrait-business-001', 75, 'Clean, confident and sharp for profiles and team pages.', ['portrait', 'linkedin', 'profile'], [
      st('contrast', { value: 10 }, 'Contrast', 'A confident base.'),
      st('shadows', { value: 12 }, 'Shadows', 'See into dark hair and jackets.'),
      st('clarity', { value: 14 }, 'Clarity', 'Defined features.'),
      st('saturation', { value: -6 }, 'Saturation', 'Natural skin.'),
      st('sharpen', { amount: 22 }, 'Sharpen', 'Crisp eyes.')
    ]),
    recipe('clean-product', 'Clean Product', 'product', 'product-beauty-001', 80, 'Even light and crisp detail for a product photo.', ['product', 'ecommerce', 'clean'], [
      st('exposure', { value: 0.1 }, 'Exposure', 'Lift a dark product shot.'),
      st('contrast', { value: 12 }, 'Contrast', 'Keep edges readable.'),
      st('saturation', { value: -6 }, 'Colour', 'Keep colours honest, not neon.'),
      st('clarity', { value: 16 }, 'Clarity', 'Show texture and material.'),
      st('sharpen', { amount: 26 }, 'Sharpen', 'Make labels and edges clearer.')
    ]),
    recipe('white-sweep', 'Bright White Background', 'product', 'product-beauty-015', 85, 'Pushes a light backdrop to clean white for listings.', ['product', 'white', 'listing'], [
      st('levels', { black: 6, white: 228, gamma: 1.08 }, 'Levels', 'Set a clean white point.'),
      st('exposure', { value: 0.08 }, 'Exposure', 'A brighter scene.'),
      st('saturation', { value: -8 }, 'Saturation', 'Remove colour casts from the backdrop.'),
      st('sharpen', { amount: 20 }, 'Sharpen', 'Crisp product edges.')
    ]),
    recipe('ecommerce-export', 'Shop Export', 'product', 'fashion-020', 100, 'Limit the long edge to 2000 pixels, sharpen, and save a smaller JPEG.', ['export', 'shop', 'resize'], [
      st('resize', { maxWidth: 2000, mode: 'high' }, 'Fit 2000px', 'Shrink only if the photo is larger than 2000 pixels wide.'),
      st('sharpen', { amount: 18 }, 'Sharpen', 'Recover a little detail after resizing.')
    ], { format: 'jpeg', quality: 82 }),
    recipe('fresh-food', 'Fresh & Tasty', 'food', 'food-002', 75, 'Juicy colour and bright, appetising light.', ['food', 'bright', 'colour'], [
      st('exposure', { value: 0.08 }, 'Exposure', 'Bright, daylight feel.'),
      st('vibrance', { value: 34 }, 'Vibrance', 'Greens and reds that look fresh.'),
      st('temperature', { value: 6 }, 'Warmth', 'Appetising warmth.'),
      st('shadows', { value: 12 }, 'Shadows', 'Open up the plate.'),
      st('clarity', { value: 14 }, 'Clarity', 'Texture you can almost taste.'),
      st('sharpen', { amount: 14 }, 'Sharpen', 'Crisp crumbs and leaves.')
    ]),
    recipe('moody-table', 'Moody Table', 'food', 'drinks-coffee-011', 75, 'Dark, rich and calm, for coffee, bread and dinner.', ['food', 'dark', 'moody'], [
      st('exposure', { value: -0.12 }, 'Exposure', 'Lower the light.'),
      st('contrast', { value: 16 }, 'Contrast', 'Deeper shadows.'),
      st('highlights', { value: -22 }, 'Highlights', 'Calm bright windows and plates.'),
      st('saturation', { value: -14 }, 'Saturation', 'Muted, earthy colour.'),
      st('temperature', { value: 8 }, 'Warmth', 'Candle-light warmth.'),
      st('vignette', { amount: 0.4 }, 'Vignette', 'Focus on the plate.')
    ]),
    recipe('vivid-landscape', 'Vivid Landscape', 'landscape', 'travel-landscape-004', 75, 'Deep skies, rich greens and crisp detail.', ['landscape', 'travel', 'vivid'], [
      st('highlights', { value: -22 }, 'Highlights', 'Bring back the sky.'),
      st('shadows', { value: 16 }, 'Shadows', 'Open the foreground.'),
      st('vibrance', { value: 28 }, 'Vibrance', 'Richer colour, careful with skin.'),
      st('contrast', { value: 10 }, 'Contrast', 'A little punch.'),
      st('clarity', { value: 22 }, 'Clarity', 'Texture in clouds and rocks.'),
      st('sharpen', { amount: 14 }, 'Sharpen', 'Crisp edges.')
    ]),
    recipe('blue-hour', 'Blue Hour', 'landscape', 'architecture-004', 75, 'Cool dusk tones with a glow in the lights.', ['city', 'night', 'cool'], [
      st('temperature', { value: -16 }, 'Warmth', 'Cool the evening air.'),
      st('contrast', { value: 10 }, 'Contrast', 'Define the shapes.'),
      st('split-tone', { shadowHue: 222, shadowAmount: 26, highlightHue: 38, highlightAmount: 18, balance: 0 }, 'Split tone', 'Blue shadows, warm lamps.'),
      st('vibrance', { value: 12 }, 'Vibrance', 'Glowing colour.'),
      st('vignette', { amount: 0.25 }, 'Vignette', 'A darker frame.')
    ]),
    recipe('misty-morning', 'Misty Morning', 'landscape', 'real-estate-016', 75, 'Soft, cool and quiet, like early fog.', ['landscape', 'soft', 'fog'], [
      st('exposure', { value: 0.1 }, 'Exposure', 'Morning brightness.'),
      st('contrast', { value: -16 }, 'Contrast', 'Soft, foggy light.'),
      st('fade', { amount: 22 }, 'Fade', 'Milky blacks.'),
      st('saturation', { value: -18 }, 'Saturation', 'Quiet colour.'),
      st('temperature', { value: -8 }, 'Warmth', 'Cool dawn air.'),
      st('clarity', { value: -12 }, 'Clarity', 'Diffuse the haze.')
    ]),
    recipe('vintage-film', 'Vintage Film', 'film', 'portrait-lifestyle-005', 80, 'Faded colour, warm highlights, cool shadows and fine grain.', ['film', 'vintage', 'retro'], [
      st('contrast', { value: -6 }, 'Contrast', 'Gentle, printed contrast.'),
      st('saturation', { value: -18 }, 'Saturation', 'Aged colour.'),
      st('temperature', { value: 12 }, 'Warmth', 'Warm paper tone.'),
      st('split-tone', { shadowHue: 190, shadowAmount: 24, highlightHue: 42, highlightAmount: 24, balance: 0 }, 'Split tone', 'Cyan shadows, cream highlights.'),
      st('fade', { amount: 26 }, 'Fade', 'Lifted, matte blacks.'),
      st('grain', { amount: 20 }, 'Grain', 'Fine film grain.'),
      st('vignette', { amount: 0.22 }, 'Vignette', 'Soft lens fall-off.')
    ]),
    recipe('warm-negative', 'Warm Negative', 'film', 'portrait-lifestyle-003', 75, 'Creamy colour-negative film: soft contrast, warm skin, gentle grain.', ['film', 'warm', 'analog'], [
      st('exposure', { value: 0.06 }, 'Exposure', 'Slightly over, like a well-fed negative.'),
      st('highlights', { value: -12 }, 'Highlights', 'Soft roll-off.'),
      st('temperature', { value: 9 }, 'Warmth', 'Warm skin.'),
      st('saturation', { value: -8 }, 'Saturation', 'Pastel-leaning colour.'),
      st('split-tone', { shadowHue: 185, shadowAmount: 10, highlightHue: 35, highlightAmount: 14, balance: 0 }, 'Split tone', 'Film colour separation.'),
      st('fade', { amount: 8 }, 'Fade', 'Slightly lifted blacks.'),
      st('grain', { amount: 10 }, 'Grain', 'Gentle grain.')
    ]),
    recipe('teal-orange', 'Teal & Orange', 'film', 'people-photo-18', 85, 'The blockbuster grade: teal shadows, orange highlights.', ['cinematic', 'night', 'bold'], [
      st('contrast', { value: 16 }, 'Contrast', 'Bold separation.'),
      st('split-tone', { shadowHue: 188, shadowAmount: 36, highlightHue: 28, highlightAmount: 30, balance: 0 }, 'Split tone', 'Complementary teal and orange.'),
      st('saturation', { value: -6 }, 'Saturation', 'Keep it from going neon.'),
      st('clarity', { value: 10 }, 'Clarity', 'A little bite.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Cinema framing.')
    ]),
    recipe('instant-fade', 'Instant Fade', 'film', 'people-photo-02', 80, 'A sun-bleached instant print: faded, warm and dreamy.', ['instant', 'retro', 'faded'], [
      st('fade', { amount: 30 }, 'Fade', 'Washed-out blacks.'),
      st('contrast', { value: -10 }, 'Contrast', 'Soft print contrast.'),
      st('saturation', { value: -22 }, 'Saturation', 'Bleached colour.'),
      st('temperature', { value: 14 }, 'Warmth', 'Warm, yellowed print.'),
      st('split-tone', { shadowHue: 165, shadowAmount: 14, highlightHue: 48, highlightAmount: 20, balance: 10 }, 'Split tone', 'Green-cyan shadows, yellow highlights.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Darker print edges.')
    ]),
    recipe('classic-bw', 'Classic Black & White', 'bw', 'people-photo-26', 100, 'Rich, balanced monochrome with real blacks.', ['black and white', 'mono', 'classic'], [
      st('saturation', { value: -100 }, 'Black & white', 'Remove colour.'),
      st('contrast', { value: 18 }, 'Contrast', 'Rich tones.'),
      st('clarity', { value: 12 }, 'Clarity', 'Texture and depth.'),
      st('sharpen', { amount: 12 }, 'Sharpen', 'Crisp detail.')
    ]),
    recipe('noir', 'Noir', 'bw', 'people-photo-29', 100, 'Hard light, deep blacks and grain for drama.', ['black and white', 'noir', 'dramatic'], [
      st('saturation', { value: -100 }, 'Black & white', 'Remove colour.'),
      st('contrast', { value: 34 }, 'Contrast', 'Hard, dramatic light.'),
      st('exposure', { value: -0.1 }, 'Exposure', 'Darker mood.'),
      st('clarity', { value: 20 }, 'Clarity', 'Gritty texture.'),
      st('grain', { amount: 18 }, 'Grain', 'Fast-film grain.'),
      st('vignette', { amount: 0.5 }, 'Vignette', 'Heavy frame.')
    ]),
    recipe('silver-matte', 'Silver Matte', 'bw', 'fashion-001', 100, 'Soft, airy monochrome with matte blacks and a cool silver tone.', ['black and white', 'matte', 'soft'], [
      st('saturation', { value: -100 }, 'Black & white', 'Remove colour.'),
      st('fade', { amount: 24 }, 'Fade', 'Matte blacks.'),
      st('contrast', { value: -4 }, 'Contrast', 'Gentle tones.'),
      st('split-tone', { shadowHue: 215, shadowAmount: 10, highlightHue: 215, highlightAmount: 4, balance: -20 }, 'Silver tone', 'A cool, silvery cast.'),
      st('grain', { amount: 8 }, 'Grain', 'A little tooth.')
    ]),
    recipe('sepia-print', 'Sepia Print', 'bw', 'interiors-002', 100, 'Warm brown-toned print, like an old photograph.', ['sepia', 'vintage', 'warm'], [
      st('saturation', { value: -100 }, 'Black & white', 'Start from monochrome.'),
      st('split-tone', { shadowHue: 28, shadowAmount: 34, highlightHue: 40, highlightAmount: 26, balance: 0 }, 'Sepia tone', 'Brown shadows, cream highlights.'),
      st('fade', { amount: 14 }, 'Fade', 'An aged print.'),
      st('contrast', { value: 6 }, 'Contrast', 'Keep the print lively.'),
      st('vignette', { amount: 0.25 }, 'Vignette', 'Darkened edges.')
    ]),
    recipe('feed-pop', 'Feed Pop', 'social', 'drinks-coffee-012', 75, 'Bright, punchy and clean, made to stand out in a feed.', ['social', 'instagram', 'bright'], [
      st('exposure', { value: 0.06 }, 'Exposure', 'Bright and airy.'),
      st('contrast', { value: 14 }, 'Contrast', 'Punch.'),
      st('vibrance', { value: 34 }, 'Vibrance', 'Colour that pops.'),
      st('clarity', { value: 10 }, 'Clarity', 'Crisp on small screens.'),
      st('sharpen', { amount: 14 }, 'Sharpen', 'Survives compression.')
    ]),
    recipe('pastel-dream', 'Pastel Dream', 'social', 'nature-botanical-005', 75, 'Light, soft and pink-tinted, for an airy feed.', ['pastel', 'soft', 'pink'], [
      st('exposure', { value: 0.14 }, 'Exposure', 'Light and bright.'),
      st('contrast', { value: -14 }, 'Contrast', 'Soft.'),
      st('saturation', { value: -10 }, 'Saturation', 'Pastel colour.'),
      st('fade', { amount: 16 }, 'Fade', 'Powdery blacks.'),
      st('split-tone', { shadowHue: 205, shadowAmount: 12, highlightHue: 335, highlightAmount: 16, balance: 10 }, 'Split tone', 'Blue shadows, pink light.')
    ]),
    recipe('clean-scan', 'Clean Scan', 'document', 'books-03', 100, 'Turns a phone photo of a page into a clean, readable scan.', ['document', 'scan', 'paper'], [
      st('levels', { black: 40, white: 200, gamma: 1.1 }, 'Levels', 'White paper, dark ink.'),
      st('saturation', { value: -60 }, 'Saturation', 'Remove paper colour casts.'),
      st('contrast', { value: 10 }, 'Contrast', 'Crisp letters.'),
      st('sharpen', { amount: 34 }, 'Sharpen', 'Readable small print.')
    ], { format: 'jpeg', quality: 88 }),
    recipe('whiteboard', 'Whiteboard', 'document', 'paper-02', 100, 'Clears glare and grey from whiteboard and notebook photos, keeps marker colours.', ['document', 'whiteboard', 'notes'], [
      st('levels', { black: 50, white: 190, gamma: 1.05 }, 'Levels', 'A white board, not a grey one.'),
      st('vibrance', { value: 30 }, 'Vibrance', 'Bright marker colours.'),
      st('sharpen', { amount: 30 }, 'Sharpen', 'Readable writing.')
    ], { format: 'png', quality: 90 }),
    recipe('crisp-receipt', 'Crisp Receipt', 'document', 'paper-01', 100, 'High-contrast black and white for receipts and forms.', ['document', 'receipt', 'black and white'], [
      st('saturation', { value: -100 }, 'Black & white', 'Ink only.'),
      st('levels', { black: 70, white: 185, gamma: 1 }, 'Levels', 'Pure white paper.'),
      st('contrast', { value: 18 }, 'Contrast', 'Bold text.'),
      st('sharpen', { amount: 40 }, 'Sharpen', 'Sharp small print.')
    ], { format: 'png', quality: 90 }),
    /* Signature looks: bold grades shown first on the recipes page, each on a photo that suits it. */
    recipe('teal-dream', 'Teal Dream', 'landscape', 'nature-botanical-003', 90, 'Deep teal backdrop, warm subject: the dreamy macro look.', ['macro', 'teal', 'dreamy', 'nature'], [
      st('temperature', { value: -22 }, 'Warmth', 'Cool the whole frame.'),
      st('tint', { value: -6 }, 'Tint', 'A little green-cyan.'),
      st('split-tone', { shadowHue: 200, shadowAmount: 55, highlightHue: 34, highlightAmount: 30, balance: -10 }, 'Split tone', 'Teal shadows, warm light on the subject.'),
      st('contrast', { value: 18 }, 'Contrast', 'Depth without harsh edges.'),
      st('highlights', { value: -20 }, 'Highlights', 'Soft, glowing bokeh.'),
      st('vibrance', { value: 22 }, 'Vibrance', 'Rich, even colour.'),
      st('fade', { amount: 10 }, 'Fade', 'Velvet blacks.'),
      st('vignette', { amount: 0.35 }, 'Vignette', 'Draw the eye in.')
    ]),
    recipe('subway-gold', 'Subway Gold', 'film', 'fashion-015', 90, 'Inky blacks and saturated gold, like a fashion campaign.', ['fashion', 'gold', 'bold', 'street'], [
      st('contrast', { value: 30 }, 'Contrast', 'Hard, graphic light.'),
      st('levels', { black: 18, white: 250, gamma: 0.95 }, 'Levels', 'Inky blacks.'),
      st('split-tone', { shadowHue: 30, shadowAmount: 20, highlightHue: 46, highlightAmount: 44, balance: 10 }, 'Split tone', 'Gold through the light.'),
      st('saturation', { value: 16 }, 'Saturation', 'Bold colour.'),
      st('temperature', { value: 14 }, 'Warmth', 'Warm the scene.'),
      st('clarity', { value: 14 }, 'Clarity', 'Crisp textures.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Focus on the subject.')
    ]),
    recipe('press-print', 'Press Print', 'film', 'people-photo-20', 90, 'Teal sky, faded blacks, heavy grain and a rounded black frame, like a film scan.', ['film', 'grain', 'frame', 'editorial'], [
      st('temperature', { value: -6 }, 'Warmth', 'Cool the sky.'),
      st('contrast', { value: 14 }, 'Contrast', 'Printed contrast.'),
      st('split-tone', { shadowHue: 178, shadowAmount: 34, highlightHue: 36, highlightAmount: 26, balance: 0 }, 'Split tone', 'Teal shadows, cream highlights.'),
      st('saturation', { value: -12 }, 'Saturation', 'Film colour.'),
      st('fade', { amount: 22 }, 'Fade', 'Lifted blacks.'),
      st('grain', { amount: 34 }, 'Grain', 'Heavy film grain.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Lens fall-off.'),
      st('border', { padding: 22, size: 0, radius: 22, color: '#0b0b0b' }, 'Frame', 'A rounded black scan frame.')
    ]),
    recipe('velvet-night', 'Velvet Night', 'landscape', 'interiors-028', 90, 'Deep blue dusk with warm lamps, for cities and interiors after dark.', ['night', 'blue', 'city', 'moody'], [
      st('exposure', { value: -0.16 }, 'Exposure', 'Darker evening.'),
      st('temperature', { value: -18 }, 'Warmth', 'Cool dusk air.'),
      st('tint', { value: 12 }, 'Tint', 'A violet edge.'),
      st('contrast', { value: 18 }, 'Contrast', 'Define the shapes.'),
      st('split-tone', { shadowHue: 250, shadowAmount: 40, highlightHue: 30, highlightAmount: 34, balance: 0 }, 'Split tone', 'Indigo shadows, warm lamps.'),
      st('vibrance', { value: 20 }, 'Vibrance', 'Glowing colour.'),
      st('vignette', { amount: 0.45 }, 'Vignette', 'A darker frame.')
    ]),
    recipe('amber-glow', 'Amber Glow', 'portrait', 'portrait-lifestyle-001', 90, 'Late-sun warmth on skin, with soft shadows and held highlights.', ['portrait', 'warm', 'sun', 'glow'], [
      st('temperature', { value: 15 }, 'Warmth', 'Late-afternoon sun.'),
      st('exposure', { value: 0.05 }, 'Exposure', 'A brighter face.'),
      st('shadows', { value: 12 }, 'Shadows', 'Open the shade.'),
      st('highlights', { value: -18 }, 'Highlights', 'Hold bright skin.'),
      st('split-tone', { shadowHue: 16, shadowAmount: 14, highlightHue: 36, highlightAmount: 22, balance: 10 }, 'Golden tone', 'Amber in the light.'),
      st('vibrance', { value: 14 }, 'Vibrance', 'Healthy colour.'),
      st('contrast', { value: 8 }, 'Contrast', 'A little depth.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'Lead the eye inward.')
    ]),
    recipe('autumn-ember', 'Autumn Ember', 'portrait', 'fashion-011', 90, 'Teal shade and ember light: a rich, cinematic portrait grade.', ['portrait', 'cinematic', 'teal', 'orange'], [
      st('temperature', { value: 10 }, 'Warmth', 'Warm the light.'),
      st('contrast', { value: 22 }, 'Contrast', 'Cinema contrast.'),
      st('shadows', { value: -10 }, 'Shadows', 'Deeper shade.'),
      st('split-tone', { shadowHue: 192, shadowAmount: 48, highlightHue: 24, highlightAmount: 40, balance: -5 }, 'Split tone', 'Teal shade, ember light.'),
      st('vibrance', { value: 30 }, 'Vibrance', 'Rich colour.'),
      st('clarity', { value: 12 }, 'Clarity', 'Texture in fabric and hair.'),
      st('vignette', { amount: 0.45 }, 'Vignette', 'A darker frame.')
    ]),
    recipe('frost-light', 'Frost Light', 'landscape', 'travel-landscape-011', 90, 'Crisp, icy blues with a warm glint, for snow, sky and winter nights.', ['winter', 'snow', 'cool', 'blue'], [
      st('temperature', { value: -26 }, 'Warmth', 'Icy air.'),
      st('exposure', { value: 0.14 }, 'Exposure', 'Bright snow.'),
      st('highlights', { value: -16 }, 'Highlights', 'Keep detail in the white.'),
      st('split-tone', { shadowHue: 210, shadowAmount: 40, highlightHue: 30, highlightAmount: 24, balance: 0 }, 'Split tone', 'Blue shadows, a warm glint.'),
      st('vibrance', { value: 26 }, 'Vibrance', 'Clear colour.'),
      st('clarity', { value: 12 }, 'Clarity', 'Crisp frost.')
    ]),
    recipe('bleach-steel', 'Bleach Steel', 'film', 'architecture-002', 90, 'Low colour, hard contrast and cool steel, for buildings and streets.', ['architecture', 'bleach bypass', 'contrast', 'cool'], [
      st('saturation', { value: -48 }, 'Saturation', 'Drain most of the colour.'),
      st('contrast', { value: 36 }, 'Contrast', 'Hard, metallic light.'),
      st('clarity', { value: 30 }, 'Clarity', 'Gritty texture.'),
      st('temperature', { value: -10 }, 'Warmth', 'Cool steel.'),
      st('levels', { black: 14, white: 245, gamma: 1 }, 'Levels', 'Deep blacks.'),
      st('sharpen', { amount: 24 }, 'Sharpen', 'Crisp edges.'),
      st('vignette', { amount: 0.3 }, 'Vignette', 'A heavier frame.')
    ]),
    recipe('colour-fix', 'Colour Fix', 'social', 'food-028', 90, 'Clears a dull, grey cast: real blacks, clean whites and lively colour.', ['correction', 'colour', 'bright', 'everyday'], [
      st('levels', { black: 16, white: 236, gamma: 1.04 }, 'Levels', 'Set real blacks and whites.'),
      st('contrast', { value: 20 }, 'Contrast', 'A clear base.'),
      st('vibrance', { value: 42 }, 'Vibrance', 'Bring colour back.'),
      st('temperature', { value: 6 }, 'Warmth', 'Daylight warmth.'),
      st('shadows', { value: 12 }, 'Shadows', 'Open the dark parts.'),
      st('clarity', { value: 18 }, 'Clarity', 'Texture and detail.'),
      st('sharpen', { amount: 22 }, 'Sharpen', 'Crisp edges.')
    ]),
    recipe('moss-matte', 'Moss Matte', 'film', 'wellness-fitness-002', 90, 'Muted greens, matte blacks and fine grain, for quiet outdoor moments.', ['film', 'green', 'matte', 'forest'], [
      st('hue', { value: -8 }, 'Hue shift', 'Pull greens toward moss.'),
      st('saturation', { value: -20 }, 'Saturation', 'Quiet colour.'),
      st('temperature', { value: 4 }, 'Warmth', 'A touch of warmth.'),
      st('fade', { amount: 26 }, 'Fade', 'Matte blacks.'),
      st('contrast', { value: -6 }, 'Contrast', 'Soft light.'),
      st('split-tone', { shadowHue: 150, shadowAmount: 26, highlightHue: 48, highlightAmount: 18, balance: 0 }, 'Split tone', 'Green shade, cream light.'),
      st('grain', { amount: 14 }, 'Grain', 'Fine grain.')
    ])
  ];
  });
})();
