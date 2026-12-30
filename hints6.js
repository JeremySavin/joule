// Meal corrections entered by the person taking the photo. This parser never
// returns nutrition from guesswork or changes diary rows. Measures and recipe
// names are reviewable. An explicit quantity can still be an approximate weight.
(() => {
  'use strict';

  // Each line points to an existing food, in preference to incidental tag matches.
  // An exact custom food entered by the user can also be selected by name.
  const aliases = `
Chicken breast, cooked|chicken|chicken breast|chicken breasts|chicken fillet|chicken breast fillet|skinless chicken breast|boneless chicken breast|poulet|blanc de poulet|filet de poulet|escalope de poulet
Chicken thigh, cooked|chicken thigh|chicken thighs|chicken thigh fillet|cuisse de poulet
Roast chicken with skin|rotisserie chicken|bbq chicken|chicken with skin|roast chicken with skin|poulet roti avec peau
Turkey breast, roasted|turkey breast|turkey|dinde|blanc de dinde
Lean beef mince, cooked|ground beef|beef mince|minced beef|lean beef mince|lean ground beef|boeuf hache|steak hache
Beef mince, 5% fat, raw|raw lean beef mince|raw lean ground beef|5% beef mince|5% fat beef mince
Beef mince, 15% fat, raw|15% beef mince|15% fat beef mince
Beef steak, grilled|steak|beef steak|sirloin|sirloin steak|rump|rump steak|porterhouse|porterhouse steak|entrecote|bavette|steak de boeuf
Roast beef, lean|roast beef|roasted beef|rosbif
Beef sausage, grilled|beef sausage|beef sausages|sausages|sausage|snags|snag|saucisse
Kangaroo steak, grilled|kangaroo steak|roo steak
Roast lamb, leg|lamb|roast lamb|agneau
Lamb chop, grilled|lamb chop|lamb chops
Pork loin, roasted|pork loin|roast pork|loin of pork|porc roti
Pork belly, roasted|pork belly
Ham, sliced|ham|jambon
Bacon, grilled|bacon|rashers of bacon
Egg, boiled|eggs|egg|boiled egg|boiled eggs|hard boiled eggs|hard boiled egg|soft boiled eggs|soft boiled egg|oeuf|oeufs|oeuf dur|oeufs durs|eggs boiled
Egg, whole, boiled or poached|poached eggs|poached egg|eggs poached|oeuf poche|oeufs poches
Egg, fried|fried egg|fried eggs|eggs fried|sunny side up eggs|sunny side up egg|oeuf au plat|oeufs au plat
Egg, raw|eggs raw|raw eggs|raw egg|oeuf cru|oeufs crus
Egg white, raw|egg white|egg whites|raw egg whites|blanc d oeuf|blancs d oeufs
Egg, white, cooked|cooked egg whites|cooked egg white|egg white cooked|egg whites cooked
Egg white omelet, scrambled, or fried|egg white omelette|egg white omelet|scrambled egg whites
Egg salad sandwich on white|egg salad sandwich|egg sandwich
Scrambled eggs|scrambled egg|scrambled eggs|eggs scrambled|oeufs brouilles|oeuf brouille
Omelette, plain|egg omelette|egg omelet|eggs omelette|eggs omelet|omelette|omelet|plain omelette
Salmon, grilled|salmon|salmon fillet|salmon steak|atlantic salmon|saumon|pave de saumon
Smoked salmon|smoked salmon|saumon fume
Barramundi, grilled|barra|barramundi
White fish, baked|white fish|fish|fish fillet|cod|snapper|poisson|poisson blanc|cabillaud
Tuna in springwater, drained|tuna|tuna in water|tuna in springwater|canned tuna|tinned tuna|thon|thon au naturel
Tuna in oil, drained|tuna in oil|tuna in olive oil|thon a l huile
Fish, tuna, raw|raw tuna|tuna raw|thon cru
Fish, tuna, cooked|grilled tuna|tuna steak
Sardines in oil, drained|sardines|sardines in oil
Prawns, cooked|prawns|prawn|shrimp|shrimps|crevettes
Fish, battered and fried|battered fish|fried fish|poisson frit
Full cream milk|milk|whole milk|full fat milk|lait|lait entier
Reduced fat milk|low fat milk|lite milk|light milk|2% milk|lait demi ecreme
Skim milk|skimmed milk|fat free milk|lait ecreme
Soy milk, unsweetened|soy milk|soya milk|lait de soja
Almond milk, unsweetened|almond milk|lait d amande
Oat milk|lait d avoine
Greek yoghurt, high protein|greek yogurt|greek yoghurt|high protein yoghurt|high protein yogurt|low fat greek yoghurt|low fat greek yogurt|plain greek yogurt|plain greek yoghurt|greek yoghurt low fat|greek yogurt low fat|0% fat greek yogurt|0% fat greek yoghurt|0% greek yogurt|0% greek yoghurt|skyr|yaourt grec
Greek yoghurt, full fat|full fat greek yogurt|full fat greek yoghurt|greek yogurt full fat|greek yoghurt full fat|yaourt grec entier
Natural yoghurt|yogurt|yoghurt|plain yogurt|plain yoghurt|yaourt|yaourt nature
Fruit yoghurt|fruit yogurt|flavoured yoghurt|flavored yogurt
Cottage cheese|cottage
Cheddar cheese|cheese|cheddar|tasty cheese|fromage
Feta|fetta
Halloumi|haloumi
Whey protein powder|whey shake|whey protein shake|chocolate whey protein|whey|protein powder|whey powder|whey protein|whey concentrate|wpc|poudre de proteine
Whey isolate powder|whey isolate|whey protein isolate|isolate|wpi
Plant protein powder|plant protein|vegan protein powder|pea protein powder
Protein bar, chocolate|protein bars|protein bar|barre proteinee
High protein milk drink|protein milk|protein drink|protein shake
Wholemeal bread|brown bread|whole wheat bread|wholegrain bread|wholemeal toast|whole wheat toast|brown toast|pain complet
White bread|white toast|white bread toast|bread|toast|pain|pain blanc|pain grille|tartine|tartines
Multigrain bread|multigrain toast|grain bread
Sourdough bread|sourdough|sourdough toast|pain au levain
Bread roll, white|bread roll|roll|burger bun|bun
Bagel, plain|bagel|bagels
Croissant, butter|croissant|croissants
Wrap, flour tortilla|wrap|tortilla|tortilla wrap|flour tortilla
Pita bread|pita|pitta
Naan bread|naan
Wheat biscuits, cereal|weetbix|weet bix|weetabix
Corn flakes|cornflakes
Muesli, natural|muesli
Rolled oats, dry|oats|rolled oats|oat flakes|oats dry|dry oats|raw oats|dry rolled oats|flocons d avoine|flocon d avoine|avoine
Porridge, cooked with water|porridge|oatmeal|cooked oats|oats cooked|cooked rolled oats|avoine cuite
White rice, cooked|rice cooked|cooked rice|rice|steamed rice|white rice|basmati rice|basmati|jasmine rice|jasmine|riz|riz blanc|riz basmati
Brown rice, cooked|brown rice|riz complet
Pasta, cooked|pasta|spaghetti|penne|fusilli|macaroni|pates|tagliatelle
Couscous, cooked|couscous|semoule
Quinoa, cooked|quinoa
Rice noodles, cooked|rice noodles|vermicelli|nouilles de riz
Egg noodles, cooked|egg noodles|noodles|nouilles
Rice cakes, plain|rice cakes
Tofu, firm|tofu|firm tofu
Tofu, silken|silken tofu|soft tofu
Edamame, cooked|edamame
Chickpeas, canned and drained|chickpeas|garbanzo beans|pois chiches
Lentils, cooked|lentils|lentilles
Kidney beans, drained|kidney beans|red kidney beans|haricots rouges
Black beans, drained|black beans|haricots noirs
Baked beans in tomato sauce|baked beans
Falafel, fried|falafel|falafels
Hummus|houmous
Potato, boiled|potatoes|potato|boiled potatoes|boiled potato|potatoes boiled|steamed potatoes|pommes de terre|pomme de terre
Potato, baked plain|baked potato|baked potatoes|jacket potato|potatoes baked|roast potatoes without oil|roast potatoes no oil|pommes de terre au four
Roast potatoes with oil|roast potatoes|roast potato|roasted potatoes|roasted potato|roasties|potatoes roasted|pommes de terre roties
Mashed potato with milk|mash|mash potato|mashed potato|mashed potatoes|puree|puree de pommes de terre
Sweet potato, casserole or mashed|mashed sweet potato|sweet potato mash
Sweet potato, baked plain|sweet potato|sweet potatoes|baked sweet potato|roasted sweet potato|kumara|patate douce|patates douces
Pumpkin, baked plain|pumpkin|roast pumpkin|roasted pumpkin|butternut pumpkin|potiron
Broccoli, steamed|broccoli|brocoli|broccolis
Cauliflower, steamed|cauliflower|chou fleur
Green beans, steamed|green beans|haricots verts
Green peas, cooked|green peas|peas|petits pois
Sweetcorn kernels, cooked|corn|sweet corn|sweetcorn|mais
Mixed vegetables, steamed|veggie mix|mixed vegies|veg|veggies|vegies|vegetables|mixed vegetables|mixed veg|mixed veggies|greens|legumes
Carrot, raw|carrot|carrots|carotte|carottes
Tomato, raw|tomato|tomatoes|cherry tomatoes|tomate|tomates
Cucumber, raw|cucumber|concombre
Capsicum, raw|capsicum|bell pepper|red pepper|poivron
Lettuce, raw|lettuce|laitue
Baby spinach, raw|spinach|baby spinach|epinards
Spinach, cooked|cooked spinach|spinach cooked|steamed spinach
Mushrooms, raw|mushroom|mushrooms|champignons
Onion, raw|onion|onions|oignon
Zucchini, raw|zucchini|courgette
Beetroot, canned|beetroot
Garden salad, no dressing|salad|green salad|salad leaves|garden salad|side salad|mixed salad|mixed greens|salade|salade verte
Banana|bananas|banane|bananes
Apple|apples|pomme|pommes
Avocado|avocados|avo|smashed avo|smashed avocado|avocat
Orange|oranges
Mandarin|mandarins|clementine|mandarine
Pear|pears|poire
Kiwi fruit|kiwi|kiwifruit
Mango|mangue
Watermelon|pasteque
Pineapple|ananas
Peach|peche|peches
Grapes|grape|raisin
Strawberries|strawberry|fraises
Blueberries|blueberry|myrtilles
Raspberries|raspberry|framboises
Mixed berries, unsweetened|berries|mixed berries|frozen berries|fruits rouges
Fruit salad, fresh|fruit salad|salade de fruits
Medjool dates|dates
Almonds|almond|amandes
Cashews|cashew|noix de cajou
Walnuts|walnut
Mixed nuts|nuts|noix
Peanuts, roasted|peanuts|cacahuetes
Chia seeds|chia|graines de chia
Peanut butter|pb|beurre de cacahuete|beurre de cacahuetes
Olive oil|oil|extra virgin olive oil|evoo|cooking oil|huile|huile d olive
Canola oil|vegetable oil|rapeseed oil|huile de colza
Butter|beurre
Yeast extract spread|vegemite|marmite
Strawberry jam|jam|confiture
Honey|miel
Sugar, white|sugar|sucre
Mayonnaise|mayo
Tomato sauce|ketchup|sauce tomate
BBQ sauce|barbecue sauce
Soy sauce|soya sauce|sauce soja
Sweet chilli sauce|sweet chili sauce
Basil pesto|pesto|pesto sauce
Vinaigrette|salad dressing|dressing
Gravy, prepared|gravy
Chicken, fried, coated, skin / coating eaten|fried chicken|crispy fried chicken|poulet frit
Chicken tenders or strips|chicken tenders|chicken strips|chicken tenderloins
Chicken schnitzel, fried|chicken schnitzel|schnitzel|schnitty|crumbed chicken|poulet pane
Chicken parmigiana|chicken parmi|parmi|parmy|chicken parmy|chicken parma
Butter chicken, no rice|butter chicken|murgh makhani
Chicken curry|curry chicken|poulet au curry
Beef stew|beef casserole|ragout de boeuf
Chicken stir-fry, no rice|stir fried chicken|chicken stir fried|chicken stir fry|stir fry chicken
Vegetable curry, no rice|vegetable curry|veggie curry
Mixed fried rice|fried rice|egg fried rice|riz cantonais
Spaghetti bolognese|spag bol|pasta bolognese|pates bolognaise
Beef lasagne|lasagna|lasagne|lasagnes
Meat pie, beef|meat pie|beef pie
Hot chips, fried|chips|hot chips|fries|french fries|frites
Hash brown|hash browns|hashbrowns|hashbrown
Beef cheeseburger|cheeseburger|cheese burger
Hamburger|burger|beef burger
Pizza, margherita|margherita pizza|margarita pizza|cheese pizza|pizza margherita
Pizza, pepperoni|pepperoni pizza|pizza pepperoni
Chicken salad wrap|chicken wrap
Ham and cheese toastie|ham cheese toastie|croque monsieur
Egg and bacon roll|bacon and egg roll|bacon egg roll
Chicken salad sandwich|chicken sandwich
Chicken Caesar salad|caesar salad with chicken|chicken caesar
Coleslaw, creamy|coleslaw|slaw
Potato salad, creamy|potato salad
Salmon avocado sushi roll|salmon avo sushi roll
Potato crisps|crisps
Vanilla ice cream|vanilla icecream
Coffee, pre-lightened|coffee with milk|coffee with cream|white coffee|cafe au lait
Coffee, black|coffee|long black|black coffee|espresso|americano|cafe|cafe noir
Flat white, full cream|flat white
Latte, full cream|latte|cafe latte
Latte, skim|skinny latte|skim latte
Cappuccino, full cream|cappuccino
Iced coffee, sweetened milk|iced coffee
Apple juice, 100%|apple juice|jus de pomme
Orange juice|jus d orange|fresh orange juice
Soft drink, cola, diet|diet coke|diet cola|pepsi max|coke zero|coca cola zero|cola zero|zero sugar cola|zero sugar coke|cola zero sugar|coke zero sugar
Cola, regular|cola|coca cola|coke
Coffee, Latte, with non-dairy milk|soy latte|oat latte|almond latte|soy milk latte|oat milk latte|almond milk latte|latte with almond milk|latte with soy milk|latte with oat milk
Coffee, Cappuccino, with non-dairy milk|soy cappuccino|oat cappuccino|almond cappuccino|cappuccino with oat milk|cappuccino with almond milk|cappuccino with soy milk
Hot chocolate / cocoa|hot chocolate|hot cocoa
Chocolate hazelnut spread|nutella
Chicken breast, raw|raw chicken breast|chicken breast raw|raw chicken|chicken raw|blanc de poulet cru|poulet cru
Chicken thigh, raw|raw chicken thigh|raw chicken thighs|chicken thighs raw|chicken thigh raw|cuisse de poulet crue
Beef steak, lean, raw|raw steak|steak raw|raw beef steak|beef steak raw|steak cru
Salmon, raw|raw salmon|salmon raw|raw salmon fillet|salmon fillet raw|saumon cru
White rice, dry|rice dry|dry rice|dry white rice|white rice dry|raw rice|rice raw|uncooked rice|rice uncooked|raw white rice|uncooked white rice|dry basmati rice|dry jasmine rice|riz cru|riz sec|riz blanc cru
Pasta, dry|dried pasta|dry pasta|uncooked pasta|pasta dry|pasta uncooked|raw pasta|pasta raw|dry spaghetti|dry penne|pates crues|pates seches
Potato, raw|raw potato|raw potatoes|potatoes raw|pommes de terre crues
Sweet potato, raw|raw sweet potato|raw sweet potatoes|patate douce crue
Broccoli, raw|raw broccoli|brocoli cru
Cauliflower, raw|raw cauliflower|chou fleur cru
Green beans, raw|raw green beans
`
    .trim()
    .split('\n')
    .map((line) => line.split('|'));
  const cache = new WeakMap();
  const fold = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replaceAll('œ', 'oe');
  const tokensOf = (s) =>
    fold(s)
      .replace(/([a-z])[-/](?=[a-z])/g, '$1 ')
      .match(/-?(?:\d+(?:\/\d+|\.\d+)?|\.\d+)%?|[a-z]+/g) || [];
  const cooked =
    /^(Chicken (breast|thigh), cooked|Beef steak, grilled|Salmon, grilled|White fish, baked|Barramundi, grilled|Prawns, cooked|Lean beef mince, cooked|Bacon, grilled|Turkey breast, roasted|Tofu, firm)$/;
  function lexicon(rows) {
    const found = cache.get(rows);
    if (found?.size === rows.length) return found.dict;
    const byName = new Map(),
      dict = new Map();
    const standard = new Set([...(globalThis.FOODS || []), ...(globalThis.DISHES || [])]);
    // Prefer starter macros over generic survey rows for homonyms.
    for (const f of rows) {
      if (
        typeof f?.name !== 'string' ||
        !f.name ||
        f.name.length > 300 ||
        !Number.isFinite(f.grams) ||
        f.grams < 0.1 ||
        f.grams > 50000 ||
        !['kcal', 'p', 'c', 'f'].every((k) => Number.isFinite(f[k]) && f[k] >= 0 && f[k] <= 1e6)
      )
        continue;
      const name = f.name;
      const old = byName.get(name);
      // A previous double portion should not turn the next "two eggs" into four.
      if (
        !old ||
        (!standard.has(old) &&
          standard.has(f) &&
          ['kcal', 'p', 'c', 'f'].every((k) => f[k] === old[k]))
      )
        byName.set(name, f);
      const phrase = tokensOf(name).join(' ');
      if (!phrase || dict.has(phrase)) continue;
      // A survey recipe with multiple ingredients could swallow two or
      // more separate components, including independent portion weights.
      if (f.tags?.startsWith('usda ') && /\b(and|with|without|or|no|not|plus)\b/.test(phrase))
        continue;
      dict.set(phrase, f);
    }
    for (const [name, ...keys] of aliases) {
      const f = byName.get(name);
      if (!f) continue;
      for (const key of keys) {
        dict.set(key, f);
        const prep = cooked.test(name)
          ? 'cooked grilled baked roasted poached cuit cuite grille grillee'
          : /^(White rice, cooked|Brown rice, cooked|Pasta, cooked|Quinoa, cooked|Couscous, cooked|Lentils, cooked|Porridge, cooked with water|.*?, steamed)$/.test(
                name,
              )
            ? 'cooked steamed boiled cuit cuite cuits cuites vapeur'
            : '';
        if (prep)
          for (const word of prep.split(' ')) {
            if (!dict.has(word + ' ' + key)) dict.set(word + ' ' + key, f);
            if (!dict.has(key + ' ' + word)) dict.set(key + ' ' + word, f);
          }
      }
    }
    // Prefer the plain preparation even if a dish has the same name.
    for (const [base, label] of [
      ['chicken breast', 'Chicken breast, raw'],
      ['chicken', 'Chicken breast, raw'],
      ['chicken thigh', 'Chicken thigh, raw'],
      ['salmon', 'Salmon, raw'],
      ['steak', 'Beef steak, lean, raw'],
      ['potato', 'Potato, raw'],
      ['sweet potato', 'Sweet potato, raw'],
      ...['rice', 'white rice', 'jasmine rice', 'basmati rice', 'basmati', 'jasmine'].map((x) => [
        x,
        'White rice, dry',
      ]),
      ...['pasta', 'spaghetti', 'penne', 'fusilli', 'macaroni', 'tagliatelle'].map((x) => [
        x,
        'Pasta, dry',
      ]),
    ]) {
      if (!byName.has(label)) continue;
      for (const prep of label.endsWith('dry')
        ? ['dry', 'dried', 'uncooked', 'raw']
        : ['uncooked', 'raw']) {
        dict.set(prep + ' ' + base, byName.get(label));
        dict.set(base + ' ' + prep, byName.get(label));
      }
    }
    if (byName.has('Salmon, grilled')) dict.set('grilled salmon', byName.get('Salmon, grilled'));
    cache.set(rows, { size: rows.length, dict });
    return dict;
  }

  const units = new Map();
  for (const [key, list] of Object.entries({
    g: 'g gr gram grams gramme grammes gm gms',
    kg: 'kg kgs kilos kilograms kilogram kilo',
    oz: 'oz ounces ounce',
    lb: 'lb lbs pound pounds',
    ml: 'ml milliliters millilitres millilitre milliliter',
    l: 'l litre litres liter liters',
    cl: 'cl',
    cup: 'cup cups tasse tasses',
    tbsp: 'tbsp tbs tbsps tablespoons tablespoon cas',
    tsp: 'tsp tsps teaspoons teaspoon cac',
    slice: 'slice slices tranche tranches rasher rashers',
    scoop: 'scoop scoops dose doses',
    piece: 'piece pieces',
    serving: 'serving servings portion portions',
    large: 'large grand grande gros grosse',
    medium: 'medium moyen moyenne',
    small: 'small petit petite',
  }))
    for (const t of list.split(' ')) units.set(t, key);

  const numbers = new Map(
    Object.entries({
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      half: 0.5,
      quarter: 0.25,
      un: 1,
      une: 1,
      deux: 2,
      trois: 3,
      quatre: 4,
      cinq: 5,
      demi: 0.5,
      demie: 0.5,
    }),
  );
  function number(t) {
    if (numbers.has(t)) return numbers.get(t);
    if (!t || t.endsWith('%') || !/^-?[\d.]/.test(t)) return null;
    const [a, b] = t.split('/');
    return +a / (b ? +b : 1);
  }
  function quantity(a, i) {
    const start = i;
    let n = number(a[i]);
    if (n == null && a[i] === 'a' && units.has(a[i + 1])) n = 1;
    if (n == null) return null;
    i++;
    if (a[i]?.includes('/') && Number.isInteger(n)) n += number(a[i++]);
    if (a[i] === 'x') {
      i++;
      if (number(a[i]) != null) n *= number(a[i++]);
    }
    if (a[i] === 'a' && units.has(a[i + 1])) i++;
    const unit = units.get(a[i]) || 'piece';
    if (units.has(a[i])) i++;
    const size = ['small', 'medium', 'large'].includes(unit);
    if (size && units.get(a[i]) === 'slice') i++;
    const text = a.slice(start, i).join(' ');
    if (['of', 'de', 'd', 'du', 'des'].includes(a[i])) i++;
    if (['a', 'an', 'the'].includes(a[i])) i++;
    return { n, unit, i, text };
  }
  function gramsFor(f, q) {
    const mass = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237, serving: f.grams };
    if (mass[q.unit]) return mass[q.unit] * q.n;
    const volume = { l: 1000, cl: 10, ml: 1 }[q.unit];
    const u = volume ? 'ml' : q.unit;
    let factor = globalThis.Portion6?.factor?.(f, u);
    // For counts where the starting portion is explicitly
    // a single item, fall back to the row mass. Never extrapolate a cup
    // from an arbitrary serving or apply water density to every ingredient.
    if (u === 'piece' && f.name === 'Omelette, plain' && /\beggs? omelet/.test(q.label))
      factor = globalThis.Portion6?.factor?.(f, 'egg') || f.grams / 2;
    if (!factor) {
      if (
        u === 'piece' &&
        /^(Egg, (boiled|raw|fried|whole, boiled or poached)|Apple|Banana|Orange|Pear|Mandarin|Egg white, raw|Protein bar, chocolate|Croissant, butter|Bagel, plain|English muffin|Hash brown|Sausage roll|Muesli bar|Blueberry muffin)$/.test(
          f.name,
        )
      )
        factor = f.grams;
      if (u === 'piece' && f.name === 'Scrambled eggs') factor = f.grams / 2;
      if (
        (u === 'piece' || u === 'slice') &&
        /^(White|Wholemeal|Sourdough|Multigrain) bread$/.test(f.name)
      )
        factor = f.grams;
      if (
        u === 'scoop' &&
        /^(Whey protein powder|Whey isolate powder|Plant protein powder)$/.test(f.name)
      )
        factor = f.grams;
    }
    return factor ? factor * q.n * (volume || 1) : null;
  }
  const skips = new Set(
    'and with plus on alongside also a an the of de d du des au aux et but mais avec sur le la les l en i ate had some my for breakfast lunch dinner snack meal about roughly approximately approx around just serving petit dej'.split(
      ' ',
    ),
  );
  function parse(text, rows) {
    const items = [],
      unmatched = [];
    if (typeof text !== 'string' || !text.trim()) return { items, unmatched };
    if (!Array.isArray(rows) || !rows.length) return { items, unmatched: [text] };
    const dict = lexicon(rows);
    const clauses = fold(text)
      .replace(/(\d),(?=\d)/g, '$1.')
      .replace(/(\d)\s*[×*]\s*(?=\d)/g, '$1 x ')
      .replace(
        /[½¼¾⅓⅔⅛]/g,
        (c) =>
          ' ' + { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' }[c] + ' ',
      )
      .replace(/\bc(?:uilleres?)?\.?\s+a\s+(soupe|cafe)\b/g, (_, u) =>
        u === 'soupe' ? 'tbsp' : 'tsp',
      )
      .replace(/\b(?:one|un|une)\s+(?:half|demi|demie)\b/g, '1/2')
      .replace(/\b(?:and a half|et demi|et demie)\b/g, '1/2')
      .replace(/\b(coke|coca cola|cola) no sugar\b/g, 'diet cola')
      .replace(/\bno sugar (coke|coca cola|cola)\b/g, 'diet cola')
      .replace(/\b(?:roast|roasted) potatoes? (?:no oil|without oil|oil free)\b/g, 'baked potato')
      .replace(/\b(?:oil|butter|sugar|mayo)[- ]free\b/g, ' ')
      .replace(
        /\b(?:no|not|without|hold the|skip the|minus|instead of|sans|pas de)\b[^,;\n+&]*?(?=\b(?:but|mais|with|avec|on|sur)\b|[,;\n+&]|$)/g,
        ' ',
      )
      .split(/[,;\n+&|]+/);
    for (const clause of clauses) {
      const a = tokensOf(clause);
      function match(i) {
        for (let n = Math.min(12, a.length - i); n >= 1; n--) {
          const key = a.slice(i, i + n).join(' ');
          if (dict.has(key)) return { f: dict.get(key), i: i + n };
        }
        return null;
      }
      let unknown = [];
      function flush() {
        if (unknown.length) unmatched.push(unknown.join(' '));
        unknown = [];
      }
      let i = 0,
        suffixStyle = false;
      while (i < a.length) {
        const start = i;
        let token = match(i),
          q = null;
        if (!token) {
          q = quantity(a, i);
          if (q) {
            token = match(q.i);
            if (!token) {
              // Never apply an unmatched weight to a conflicting preparation.
              unknown.push(q.text);
              i = q.i;
              continue;
            }
          } else if (/^(dry|raw|dried|uncooked|cru|crue|crues)$/.test(a[i]) && match(i + 1)) {
            const m = match(i + 1);
            unknown.push(a.slice(i, m.i).join(' '));
            i = m.i;
            continue;
          } else if (skips.has(a[i])) {
            flush();
            i++;
            continue;
          } else {
            unknown.push(a[i++]);
            continue;
          }
        }
        flush();
        i = token.i;
        if (q && q.unit === 'piece' && ['scoop', 'slice'].includes(units.get(a[i]))) {
          q.unit = units.get(a[i]);
          q.text += ' ' + a[i];
          i++;
        }
        if (
          q &&
          q.unit === 'piece' &&
          /^(g|gr|gram|grams|kg|oz|lb)$/.test(a[i + 1]) &&
          a[i + 2] === 'each' &&
          number(a[i]) != null
        ) {
          const each = quantity(a, i);
          q = { ...each, n: q.n * each.n };
          i = each.i + 1;
        }
        if (!q) {
          const post = quantity(a, i);
          if (post && (suffixStyle || !match(post.i) || quantity(a, match(post.i).i))) {
            q = post;
            i = post.i;
            suffixStyle = true;
            if (
              /^(raw|dry|dried|uncooked|cru|crue|crues|sec|seches|cooked|cuit|cuite|cuites)$/.test(
                a[i],
              )
            ) {
              const labelled = dict.get(a.slice(start, token.i).join(' ') + ' ' + a[i]);
              if (labelled) {
                token.f = labelled;
                i++;
              }
            }
          }
        }
        const f = token.f;
        if (/^(dry|dried|raw|uncooked|cru|crue|crues|sec|seches)$/.test(a[i]) && !match(i)) {
          unmatched.push(a.slice(start, i + 1).join(' '));
          i++;
          continue;
        }
        const phrase = a.slice(start, i).join(' ');
        const unsizedPizza =
          /^Pizza(,|$)/i.test(f.name) &&
          q &&
          !['oz', 'lb', 'g', 'kg', 'serving'].includes(q.unit) &&
          !/(slices?|pieces?|tranches?)/.test(phrase);
        let g = q && !unsizedPizza ? gramsFor(f, { ...q, label: phrase }) : null;
        if (!g && !unsizedPizza && q && ['small', 'medium', 'large'].includes(q.unit)) {
          // Keep the count if the size is unavailable, but flag that size.
          g = gramsFor(f, { ...q, unit: 'piece', label: phrase });
          if (g) unmatched.push(q.unit + ' · ' + f.name);
        }
        if (
          q &&
          (!Number.isFinite(q.n) ||
            q.n <= 0 ||
            (g != null && (!Number.isFinite(g) || g < 0.1 || g > 50000)))
        ) {
          unmatched.push(a.slice(start, i).join(' '));
          continue;
        }
        if (q && !g) unmatched.push(q.text + ' · ' + f.name);
        const item = {
          name: f.name,
          kcal: f.kcal,
          p: f.p,
          c: f.c,
          f: f.f,
          grams: Math.round((g || f.grams) * 10) / 10,
          explicit: !!g,
          source: 'Meal description',
        };
        if (Number.isFinite(f.fibre) && f.fibre >= 0 && f.fibre <= 100) item.fibre = f.fibre;
        items.push(item);
      }
      flush();
    }
    return { items, unmatched };
  }
  globalThis.Hints6 = Object.freeze({ parse });
})();
