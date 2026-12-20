/* BLUE TAJ catalog transcribed from the supplied printed menu. */
(function (root) {
  const photos = {
    chinese: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=850&q=80',
    pizza: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=850&q=80',
    snacks: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=850&q=80',
    tandoor: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=850&q=80',
    breakfast: 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=850&q=80',
    curry: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=850&q=80',
    breads: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=850&q=80',
    drinks: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=850&q=80',
    dessert: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=850&q=80'
  };

  function category(id, name, rank, chef, subRole, desc, photo, rows) {
    const dishes = rows.trim().split('\n').filter(Boolean).map((row, index) => {
      const split = row.lastIndexOf('|');
      const dishName = row.slice(0, split).trim();
      const price = Number(row.slice(split + 1).trim());
      const words = dishName.toUpperCase().split(/\s+/);
      return {
        id: `${id}-${String(index + 1).padStart(2, '0')}`,
        name: dishName,
        titleTop: words[0],
        titleBottom: words.slice(1).join(' ') || words[0],
        price,
        rating: '4.8',
        likes: 'Menu item',
        prep: '15-20 mins',
        desc: `${dishName}, freshly prepared at The Blue Taj Restaurant.`,
        img: photo,
        ingredients: [dishName]
      };
    });
    return {
      id, name, rank, titleTop: name.toUpperCase(), titleBottom: 'BLUE TAJ MENU', rating: '4.8',
      chef: `The Blue Taj Kitchen`, subRole, desc, likes: `${dishes.length} Menu Items`, prep: 'Freshly prepared',
      accent: 'linear-gradient(135deg,#ff9944,#e85d1a)', glowHex: '#ff7a2e', ribbon: 'rgba(255,122,46,0.18)',
      img: photo, ingredients: dishes.slice(0, 5).map((dish) => dish.name), dishes
    };
  }

  const catalog = [
    category('chinese', 'Chinese', '#1 Chinese Kitchen', 'Blue Taj Wok Kitchen', 'Chinese Food', 'Chinese favourites from the restaurant menu.', photos.chinese, `
Cheese Chilly|199
Dry Manchurian|150
Gravy Manchurian|160
Mushroom Chilly|190
Mushroom Duplex|180
Corn Salt & Paper|150
Corn Chat|100
Veg. Noodles|120
Hakka Noodles|160
Paneer 65|199
Honey Chilly Potato|150
White Sauce Pasta|199
Red Sauce Pasta|189
Mix Sauce Pasta|209`),
    category('pizza', 'Pizza', '#2 Oven Baked Pizza', 'Blue Taj Pizza Kitchen', 'Regular & Medium Pizzas', 'Choose a regular or medium size for your pizza.', photos.pizza, `
Paneer Pizza - Regular|199
Paneer Pizza - Medium|279
Spicy Corn Pizza - Regular|160
Spicy Corn Pizza - Medium|240
Cheese Pizza - Regular|180
Cheese Pizza - Medium|270
Onion Pizza - Regular|120
Onion Pizza - Medium|180
Taj Special Pizza - Regular|199
Taj Special Pizza - Medium|299
Perry Perry Pizza - Regular|219
Perry Perry Pizza - Medium|289
Tandoori Pizza - Regular|209
Tandoori Pizza - Medium|279
Capsicum Pizza - Regular|119
Capsicum Pizza - Medium|179`),
    category('quick-bites', 'Quick Bites', '#3 Snacks & Small Plates', 'Blue Taj Snacks Kitchen', 'Quick Bites, Sandwiches & Soups', 'Quick bites, fries, sandwiches, burgers and soups.', photos.snacks, `
Paneer Pakora|150
Masala Papad|60
Peanut Masala|100
Chana Chaat|100
Chana Pataka|130
Hara Bhara Kabab|170
Chesse Ball|160
Paneer Popcorn|180
French Fries|109
Masala Fries|120
Peri Peri Fries|129
Veg Sandwich|100
Grilled Sandwich|109
Veg Burger|50
Chesse Burger|70
Veg Manchow Soup|100
Tomato Soup|100`),
    category('tandoor-combos', 'Tandoor & Combos', '#4 Tandoori Favourites', 'Blue Taj Tandoor Kitchen', 'Tandoori Delights & Combos', 'Charcoal tandoori starters and filling restaurant combos.', photos.tandoor, `
Paneer Tikka|200
Paneer Malai Tikka|200
Mashroom Stuff Tikka|200
Mashroom Tikka|200
Mashroom Chap Tikka|200
Soya Chap Malai Tikka|170
Tandoori Platter|360
Burger with French Fries|119
Cheese Burger with French Fries|129
Sandwich with Cold Coffee|109
Burger with Cold Coffee|119
Buy One Medium Pizza Get One Regular Pizza Free|279`),
    category('breakfast', 'Breakfast', '#5 Breakfast & Tea', 'Blue Taj Breakfast Kitchen', 'Breakfast & Parathas', 'Breakfast, tea, coffee, parathas, poha and Maggi.', photos.breakfast, `
Tea|25
Hot Coffee|50
Black Coffee|40
Aalu Paratha|40
Aalu Paratha with Ghee|60
Panner Paratha|60
Panner Paratha with Ghee|80
Mix Paratha|60
Mix Paratha with Ghee|80
Onion Paratha|40
Onion Paratha with Ghee|60
Gobhi Paratha|50
Gobhi Paratha with Ghee|70
Muli Paratha|50
Muli Paratha with Ghee|70
Methi Paratha|50
Methi Paratha with Ghee|70
Ajwain Paratha|40
Ajwain Paratha with Ghee|60
Poha Plane|80
Poha Mattar Mix|100
Veg Maggie|80
Maggie Masala|100`),
    category('veg-curries', 'Veg Curries', '#6 Blue Taj Jaiykaa', 'Blue Taj Indian Kitchen', 'Vegetarian Curries', 'Vegetarian curries and house favourites from Blue Taj Jaiykaa.', photos.curry, `
Mushroom Masala|190
Mushroom Matter|180
Mushroom Hara Chana|200
Mushroom Do Pyaza|180
Paneer Masala|200
Matter Paneer|180
Kaju Curry|250
Chana Masala|150
Paneer Bhurji|199
Dum Aalu|150
Handi Paneer|210
Masala Bhindi|130
Bhindi Do Pyaza|120
Sev Bhaaji|120
Kadi Kofta|140
Kadi Pakoda|120
Kadi Fry|100
Besan Gatta|140
Shahi Gatta|180
Sangari|220
Malai Paneer|200
Malai Matter|180
Paneer Do Pyaza|210
Matter Masala|150
Chana Paneer|200
Cheese Tomato|200
Lasun Chutney|150
Dal Makhni|150
Dal Tadka|140
Yellow Dal Fry|100
Dal Handi|140
Paneer Tika Masala|220
Paneer Lababdar|200
Paneer Pasanda|200
Malai Kofta|200
Palak Kofta|180
Palak Paneer|200
Shahi Paneer|199
Mix Veg.|180
Kadai Paneer|200
Paneer Malai Methi|200
Paneer Butter Masala|210
Aaloo Gobhi|120
Aaloo Jerra|120
Khoya Paneer|230`),
    category('breads-rice-sides', 'Breads, Rice & Sides', '#7 Roti, Rice & Sides', 'Blue Taj Indian Kitchen', 'Breads, Rice, Raita & Salad', 'Indian breads, rice, raita, dahi and fresh salads.', photos.breads, `
Plain Roti|10
Roti with Ghee|15
Tandoori Butter Roti|12
Tava Butter Roti|12
Missi Roti|30
Onion Roti|20
Malai Onion Roti|30
Butter Naan|50
Garlic Naan|60
Stuff Naan|60
Laccha Parantha|40
Plain Rice|100
Jeera Rice|110
Matter Pullav|120
Veg. Biryani|140
Fry Rice|120
Dahi Plain|60
Bundi Raita|80
Veg Raita|80
Dahi Fry|80
Fruit Raita|80
Onion Salad|40
Green Salad|60
Cucumber Salad|60
Sirka Pyaz|50`),
    category('beverages', 'Beverages', '#8 Drinks & Shakes', 'Blue Taj Beverage Bar', 'Coffee, Mocktails & Shakes', 'Coffee, cold drinks, mojitos and shakes from the menu.', photos.drinks, `
Cold Coffee - Classic|99
Cold Coffee - Hazelnut|99
Lemon Soda|50
Colddrink|50
Lasi Sweet|40
Lasi Namkeen|30
Lemon Water|20
Virgin Mojito|109
Green Apple Mojito|119
Blue Lagoon Mojito|129
Bubblegum Mojito|129
Vanilla Shake|99
Oreo Shake|129
Strawberry Shake|99
Butter Scotch Shake|99
Chocolate Shake|119`),
    category('thali-desserts', 'Thali & Desserts', '#9 Thali & Dessert', 'Blue Taj Kitchen', 'Thali, Ice Cream & Sweets', 'Complete thali meals, ice cream and traditional sweets.', photos.dessert, `
Dall Fry, Sabji, Dahi, Roti 5, Salad|120
Matter Paneer, Dall Fry, Raita, Roti 5, Salad|150
Shahi Paneer, Boondi Raita, Sabji, Dall Fry, 5 Roti, Salad, 1 Ice Cream|200
Ice Cream - 1 Scoop|30
Ice Cream - 2 Scoop|60
Rasgulla - 2 Piece|40
Gulabjamun - 2 Piece|40
Churi|70`)
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = catalog;
  if (root) root.BLUE_TAJ_MENU = catalog;
})(typeof window !== 'undefined' ? window : globalThis);
