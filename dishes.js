// Food-101 labels in torchvision's sorted class order. Never sort this table in place.
// Editable, approximate servings in grams. Nutrients per 100 g. The classifier
// recognises dishes only. It cannot determine mass, ingredients or calories.
// Rows marked FDC are rounded examples adapted from USDA FoodData Central,
// FNDDS survey CSV dated October 2024, with fibre subtracted from total carbs.
// https://fdc.nal.usda.gov/download-datasets
// The remaining rows use generic recipe estimates.
(() => {
  'use strict';
  const rows = [
    ["Apple pie", 296, 2.7, 35.7, 15.3, 125], // 0 apple_pie, FDC 2707995
    ["Baby back ribs", 254, 16.2, 11.8, 15.1, 180], // 1 baby_back_ribs, FDC 2705894
    ["Baklava", 440, 6.6, 35, 29.3, 55], // 2 baklava, FDC 2708044
    ["Beef carpaccio", 158, 20, 1.5, 8, 110], // 3 beef_carpaccio, generic estimate
    ["Beef tartare", 216, 17.4, 0.1, 15.6, 140], // 4 beef_tartare, FDC 2706394
    ["Beetroot salad", 100, 3, 9, 5.8, 170], // 5 beet_salad, generic estimate
    ["Beignets", 417, 5.5, 51.8, 20.2, 85], // 6 beignets, FDC 2708071
    ["Bibimbap", 127, 6, 16, 4.3, 420], // 7 bibimbap, generic estimate
    ["Bread pudding", 156, 5.6, 22.5, 4.9, 135], // 8 bread_pudding, FDC 2705680
    ["Breakfast burrito", 257, 11.3, 17.6, 15, 220], // 9 breakfast_burrito, FDC 2707344
    ["Bruschetta", 171, 4.3, 19.8, 7.6, 90], // 10 bruschetta, FDC 2707652
    ["Caesar salad", 145, 5.5, 6, 11, 210], // 11 caesar_salad, generic estimate
    ["Cannoli", 330, 7.5, 35, 17.8, 90], // 12 cannoli, generic estimate
    ["Caprese salad", 160, 8, 3, 13, 220], // 13 caprese_salad, generic estimate
    ["Carrot cake", 374, 2.5, 50.7, 17.5, 110], // 14 carrot_cake, FDC 2707859
    ["Ceviche", 63, 10.5, 3.1, 0.8, 170], // 15 ceviche, FDC 2706463
    ["Cheese plate", 355, 23, 2, 28.3, 85], // 16 cheese_plate, generic estimate
    ["Cheesecake", 399, 5.3, 34.3, 26.5, 110], // 17 cheesecake, FDC 2707861
    ["Chicken curry", 107, 6.5, 5.1, 6.5, 270], // 18 chicken_curry, FDC 2706437
    ["Chicken quesadilla", 287, 14.4, 25.4, 13, 210], // 19 chicken_quesadilla, FDC 2708593
    ["Chicken wings", 323, 17.8, 14.7, 21.3, 150], // 20 chicken_wings, FDC 2706068
    ["Chocolate cake", 345, 3.3, 50.6, 15.2, 110], // 21 chocolate_cake, FDC 2707866
    ["Chocolate mousse", 212, 4.2, 15.6, 15.1, 115], // 22 chocolate_mousse, FDC 2705698
    ["Churros", 419, 6, 46.3, 22.2, 90], // 23 churros, FDC 2708070
    ["Clam chowder", 93, 3.1, 8.2, 4.8, 300], // 24 clam_chowder, FDC 2707139
    ["Club sandwich", 222, 15.1, 22.1, 7.5, 230], // 25 club_sandwich, FDC 2706993
    ["Crab cakes", 214, 14.4, 4.2, 15, 125], // 26 crab_cakes, FDC 2706549
    ["Crème brûlée", 252, 4, 23, 16, 120], // 27 creme_brulee, generic estimate
    ["Croque madame", 240, 13, 15, 14.2, 220], // 28 croque_madame, generic estimate
    ["Cupcakes", 359, 2.4, 54.6, 14.3, 75], // 29 cup_cakes, FDC 2707891
    ["Deviled eggs", 198, 11.5, 1.1, 15.9, 60], // 30 deviled_eggs, FDC 2707181
    ["Doughnuts", 426, 5.5, 47.7, 22.9, 65], // 31 donuts, FDC 2708062
    ["Dumplings", 113, 6.9, 9.9, 4.6, 160], // 32 dumplings, FDC 2708708
    ["Edamame", 140, 11.5, 3.6, 7.6, 90], // 33 edamame, FDC 2707436
    ["Eggs Benedict", 288, 13.8, 7.9, 22.1, 250], // 34 eggs_benedict, FDC 2707180
    ["Escargots", 210, 14, 3, 15.8, 80], // 35 escargots, generic estimate
    ["Falafel", 334, 13, 29, 18, 110], // 36 falafel, generic estimate
    ["Filet mignon", 196, 30.5, 0, 8.2, 180], // 37 filet_mignon, FDC 2705841
    ["Fish and chips", 254, 12, 24, 12.2, 350], // 38 fish_and_chips, generic estimate
    ["Foie gras", 460, 11, 4, 44.5, 50], // 39 foie_gras, generic estimate
    ["French fries", 312, 3.4, 37.6, 14.7, 130], // 40 french_fries, FDC 2709461
    ["French onion soup", 78, 3.8, 7.5, 3.6, 320], // 41 french_onion_soup, generic estimate
    ["French toast", 273, 10.4, 31.1, 11.4, 150], // 42 french_toast, FDC 2708331
    ["Fried calamari", 234, 13.8, 13.6, 13.2, 160], // 43 fried_calamari, FDC 2706334
    ["Fried rice", 174, 3.8, 31.4, 3.2, 290], // 44 fried_rice, FDC 2708952
    ["Frozen yoghurt", 127, 3, 21.6, 3.6, 150], // 45 frozen_yogurt, FDC 2705451
    ["Garlic bread", 349, 8.3, 39.1, 16.6, 65], // 46 garlic_bread, FDC 2707626
    ["Gnocchi", 135, 2.4, 16.2, 6.3, 250], // 47 gnocchi, FDC 2708722
    ["Greek salad", 102, 3, 4, 8.2, 240], // 48 greek_salad, generic estimate
    ["Grilled cheese sandwich", 343, 11, 26.9, 20.8, 145], // 49 grilled_cheese_sandwich, FDC 2705801
    ["Grilled salmon", 259, 25.9, 0, 16.5, 170], // 50 grilled_salmon, FDC 2706287
    ["Guacamole", 155, 1.9, 1.9, 14.2, 65], // 51 guacamole, FDC 2709307
    ["Gyoza", 205, 9, 23, 8.5, 145], // 52 gyoza, generic estimate
    ["Hamburger", 289, 18.4, 16.5, 15.6, 205], // 53 hamburger, FDC 2706934
    ["Hot and sour soup", 39, 2.6, 3.8, 1.2, 280], // 54 hot_and_sour_soup, FDC 2707136
    ["Hot dog", 296, 10.8, 22.9, 17.4, 135], // 55 hot_dog, FDC 2707056
    ["Huevos rancheros", 121, 6.7, 7.1, 6.7, 245], // 56 huevos_rancheros, FDC 2707191
    ["Hummus", 243, 7.3, 9.5, 17.1, 55], // 57 hummus, FDC 2707402
    ["Ice cream", 207, 3.5, 22.9, 11, 100], // 58 ice_cream, FDC 2705630
    ["Lasagne", 139, 7.5, 14.6, 5, 320], // 59 lasagna, FDC 2708750
    ["Lobster bisque", 75, 2.3, 5, 4.8, 285], // 60 lobster_bisque, FDC 2707140
    ["Lobster roll sandwich", 211, 13, 15, 11, 195], // 61 lobster_roll_sandwich, generic estimate
    ["Macaroni and cheese", 223, 8.7, 21.9, 10.5, 270], // 62 macaroni_and_cheese, FDC 2708811
    ["Macarons", 420, 7.5, 54, 19.3, 35], // 63 macarons, generic estimate
    ["Miso soup", 24, 2.2, 1.7, 0.8, 220], // 64 miso_soup, FDC 2707455
    ["Mussels", 109, 15.1, 4.7, 2.8, 150], // 65 mussels, FDC 2706350
    ["Nachos", 265, 7.6, 22.2, 15.8, 230], // 66 nachos, FDC 2708576
    ["Omelette", 192, 11.6, 0.9, 15.8, 155], // 67 omelette, FDC 2707200
    ["Onion rings", 330, 4, 38, 18, 110], // 68 onion_rings, generic estimate
    ["Oysters", 51, 5.7, 2.7, 1.7, 85], // 69 oysters, FDC 2706351
    ["Pad Thai", 154, 8.1, 13.2, 7.5, 330], // 70 pad_thai, FDC 2708804
    ["Paella", 143, 8, 15.7, 4.8, 320], // 71 paella, FDC 2706711
    ["Pancakes", 282, 7.4, 33.2, 12.1, 165], // 72 pancakes, FDC 2708294
    ["Panna cotta", 254, 4.5, 14, 20, 120], // 73 panna_cotta, generic estimate
    ["Peking duck", 154, 5.3, 6.2, 11.8, 165], // 74 peking_duck, FDC 2706141
    ["Pho", 77, 5.8, 5.2, 3.3, 500], // 75 pho, FDC 2707124
    ["Pizza", 266, 11.4, 31, 9.7, 210], // 76 pizza, FDC 2708616
    ["Pork chop", 183, 27.5, 0, 7.5, 160], // 77 pork_chop, FDC 2705866
    ["Poutine", 225, 7, 24, 11.2, 300], // 78 poutine, generic estimate
    ["Prime rib", 289, 23.5, 0, 21.6, 200], // 79 prime_rib, FDC 2705829
    ["Pulled pork sandwich", 243, 15, 24.1, 8.8, 205], // 80 pulled_pork_sandwich, FDC 2706975
    ["Ramen", 127, 7.1, 13, 4.6, 475], // 81 ramen, FDC 2709153
    ["Ravioli", 138, 6.9, 13.7, 5.9, 260], // 82 ravioli, FDC 2708761
    ["Red velvet cake", 355, 2.8, 53.2, 14.6, 105], // 83 red_velvet_cake, FDC 2707884
    ["Risotto", 161, 4, 22, 6.3, 300], // 84 risotto, generic estimate
    ["Samosa", 310, 5.1, 31.4, 17.5, 95], // 85 samosa, FDC 2708730
    ["Sashimi", 156, 22, 0, 7.6, 130], // 86 sashimi, generic estimate
    ["Scallops", 108, 15.3, 4, 2.9, 145], // 87 scallops, FDC 2706357
    ["Seaweed salad", 85, 2, 9, 4, 100], // 88 seaweed_salad, generic estimate
    ["Prawns and grits", 146, 8, 15, 6, 310], // 89 shrimp_and_grits, generic estimate
    ["Spaghetti bolognese", 125, 5.9, 17.5, 2.6, 340], // 90 spaghetti_bolognese, FDC 2708838
    ["Spaghetti carbonara", 212, 9, 23, 9.3, 320], // 91 spaghetti_carbonara, generic estimate
    ["Spring rolls", 270, 5.6, 27.7, 14.1, 120], // 92 spring_rolls, FDC 2708700
    ["Steak", 229, 27, 0, 12.9, 205], // 93 steak, FDC 2705824
    ["Strawberry shortcake", 214, 3.3, 39.2, 4.7, 130], // 94 strawberry_shortcake, FDC 2707896
    ["Sushi", 138, 6, 23, 2.5, 205], // 95 sushi, generic estimate
    ["Tacos", 249, 15.5, 13.2, 13.9, 180], // 96 tacos, FDC 2708515
    ["Takoyaki", 187, 7.5, 22, 7.7, 155], // 97 takoyaki, generic estimate
    ["Tiramisu", 353, 5.7, 28.8, 23.9, 105], // 98 tiramisu, FDC 2705702
    ["Tuna tartare", 144, 21, 2, 5.8, 140], // 99 tuna_tartare, generic estimate
    ["Waffles", 309, 7.4, 45.8, 9.5, 130], // 100 waffles, FDC 2708312
  ];
  globalThis.DISHES = rows.map(([name,kcal,p,c,f,grams]) => ({name,kcal,p,c,f,grams}));
})();
