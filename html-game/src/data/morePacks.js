import {
  EXTRA_FIVE_LETTER_WORDS,
  EXTRA_GUESS_WHO_BOARDS,
  EXTRA_GUESS_WHO_ITEMS_BY_BOARD,
  EXTRA_WORD_GRID_WORDS,
} from './expandedPacks';

// Curated English word packs for 5-Letter Word Duel, Text Guess Who, Word Grid Co-op, and Minimal Bluff Cards

export const FIVE_LETTER_WORDS = {
  easy: [
    { id: 'w5-e1', word: 'APPLE', def: 'A crisp round fruit with red, green, or yellow skin.', example: 'She packed a fresh apple for lunch.' },
    { id: 'w5-e2', word: 'BREAD', def: 'A common baked food made from flour and water.', example: 'Warm bread smells amazing in the morning.' },
    { id: 'w5-e3', word: 'CHAIR', def: 'A piece of furniture for one person to sit on.', example: 'Pull up a chair and join our conversation.' },
    { id: 'w5-e4', word: 'CLOUD', def: 'A white or gray mass of tiny water drops floating in the sky.', example: 'Not a single cloud appeared in the blue sky.' },
    { id: 'w5-e5', word: 'DANCE', def: 'To move your body rhythmically to music.', example: 'Everyone got up to dance at the wedding.' },
    { id: 'w5-e6', word: 'DREAM', def: 'Images and stories your mind creates while you sleep, or a big goal.', example: 'Her dream is to open a small bookshop.' },
    { id: 'w5-e7', word: 'EARTH', def: 'The planet we live on, or the soil on the ground.', example: 'The astronauts watched Earth from space.' },
    { id: 'w5-e8', word: 'FRUIT', def: 'The sweet part of a plant that grows from a flower and holds seeds.', example: 'Oranges and mangoes are my favorite fruit.' },
    { id: 'w5-e9', word: 'GLASS', def: 'A clear, hard material used for windows and drinking cups.', example: 'Could I have a glass of cold water?' },
    { id: 'w5-e10', word: 'HOUSE', def: 'A building where people live.', example: 'Their house has a small garden in back.' },
    { id: 'w5-e11', word: 'LIGHT', def: 'Brightness that lets us see, or something not heavy.', example: 'Morning light filled the quiet kitchen.' },
    { id: 'w5-e12', word: 'MUSIC', def: 'Organized sounds and melodies pleasant to listen to.', example: 'Soft piano music helps me focus.' },
    { id: 'w5-e13', word: 'OCEAN', def: 'A vast body of salt water covering most of the planet.', example: 'We listened to ocean waves all evening.' },
    { id: 'w5-e14', word: 'PLANT', def: 'A living green organism that grows in soil.', example: 'Remember to water the window plant once a week.' },
    { id: 'w5-e15', word: 'RIVER', def: 'A wide natural stream of water flowing toward the sea.', example: 'A wooden bridge crosses the calm river.' },
    { id: 'w5-e16', word: 'SMILE', def: 'A happy expression made by turning up the corners of your mouth.', example: 'A friendly smile makes strangers feel welcome.' },
    { id: 'w5-e17', word: 'TABLE', def: 'A flat piece of furniture on legs used for eating or working.', example: 'Set the plates on the dining table.' },
    { id: 'w5-e18', word: 'TRAIN', def: 'A connected line of rail cars that carries passengers or cargo.', example: 'Our morning train arrived right on time.' },
  ],
  medium: [
    { id: 'w5-m1', word: 'ALARM', def: 'A warning sound or clock signal to wake you up.', example: 'I set my alarm ten minutes earlier today.' },
    { id: 'w5-m2', word: 'BLEND', def: 'To mix two or more things together smoothly.', example: 'Blend the berries and yogurt until smooth.' },
    { id: 'w5-m3', word: 'BRAVE', def: 'Ready to face danger or difficulty without giving up.', example: 'It was brave of her to speak in front of the crowd.' },
    { id: 'w5-m4', word: 'CHARM', def: 'A pleasant, attractive quality that delights people.', example: 'The old cobblestone street has timeless charm.' },
    { id: 'w5-m5', word: 'CRISP', def: 'Firm, fresh, and pleasantly crunchy or cool.', example: 'Autumn air felt crisp during our walk.' },
    { id: 'w5-m6', word: 'DRIFT', def: 'To move slowly and gently carried by wind or water.', example: 'Leaves began to drift across the quiet pond.' },
    { id: 'w5-m7', word: 'FLAME', def: 'The bright, hot glowing tongue of fire.', example: 'A single candle flame warmed the room.' },
    { id: 'w5-m8', word: 'GHOST', def: 'The imagined spirit of a person, or a faint trace.', example: 'They told playful ghost stories around the campfire.' },
    { id: 'w5-m9', word: 'HABIT', def: 'Something you do regularly, often without thinking.', example: 'Reading before bed is a relaxing habit.' },
    { id: 'w5-m10', word: 'IVORY', def: 'A smooth creamy-white color or tusk material.', example: 'The notebook had thick ivory pages.' },
    { id: 'w5-m11', word: 'LEMON', def: 'A bright yellow citrus fruit with a sharp sour taste.', example: 'Squeeze a bit of lemon over the grilled fish.' },
    { id: 'w5-m12', word: 'NOBLE', def: 'Having high moral character, generosity, and honor.', example: 'Helping neighbors in need is a noble act.' },
    { id: 'w5-m13', word: 'ORBIT', def: 'The curved path an object takes around a star or planet.', example: 'The satellite stays in a steady orbit above us.' },
    { id: 'w5-m14', word: 'PEARL', def: 'A smooth, glowing gem formed inside an oyster shell.', example: 'Raindrops shone like tiny pearls on the leaves.' },
    { id: 'w5-m15', word: 'QUEST', def: 'A long search or journey toward an important goal.', example: 'Their quest for the best coffee took all weekend.' },
    { id: 'w5-m16', word: 'SPARK', def: 'A tiny flash of fire, or the start of an exciting idea.', example: 'One question was the spark for a lively debate.' },
    { id: 'w5-m17', word: 'TRAIL', def: 'A rough path through nature, or marks left behind.', example: 'We followed the forest trail up to the overlook.' },
    { id: 'w5-m18', word: 'VIVID', def: 'Bright, clear, and full of strong detail in the mind.', example: 'I still have vivid memories of that summer.' },
  ],
  hard: [
    { id: 'w5-h1', word: 'ABYSS', def: 'A deep, seemingly bottomless space or chasm.', example: 'Divers peered into the dark ocean abyss.' },
    { id: 'w5-h2', word: 'BLITZ', def: 'A sudden, intense burst of effort or energy.', example: 'We did a quick cleanup blitz before guests arrived.' },
    { id: 'w5-h3', word: 'CRYPT', def: 'An underground stone chamber beneath an old church.', example: 'Tour guides led us down into the quiet crypt.' },
    { id: 'w5-h4', word: 'EPOCH', def: 'A notable period in history marked by big changes.', example: 'The printing press opened a new epoch of learning.' },
    { id: 'w5-h5', word: 'FJORD', def: 'A narrow, deep sea inlet carved between steep cliffs.', example: 'The ferry glided calmly through the misty fjord.' },
    { id: 'w5-h6', word: 'GLYPH', def: 'A carved or written symbol representing a sound or idea.', example: 'Scholars studied every ancient glyph on the wall.' },
    { id: 'w5-h7', word: 'HAVEN', def: 'A peaceful, safe place offering shelter and rest.', example: 'The sunlit courtyard became a quiet haven.' },
    { id: 'w5-h8', word: 'IRONY', def: 'A twist where the outcome is the opposite of what was expected.', example: 'The irony of forgetting his notes on memory made everyone laugh.' },
    { id: 'w5-h9', word: 'KNACK', def: 'A natural skill or clever ease at doing something.', example: 'She has a real knack for explaining tricky grammar.' },
    { id: 'w5-h10', word: 'LUCID', def: 'Clear, easy to understand, and sharp in thought.', example: 'He gave a lucid summary of the complex chapter.' },
    { id: 'w5-h11', word: 'MIRTH', def: 'Warm amusement, joy, and lighthearted laughter.', example: 'The dinner table echoed with friendly mirth.' },
    { id: 'w5-h12', word: 'NEXUS', def: 'A central point where different ideas or paths connect.', example: 'The harbor city served as a nexus of trade.' },
    { id: 'w5-h13', word: 'PIQUE', def: 'To spark someone’s curiosity or interest suddenly.', example: 'The mysterious title managed to pique my curiosity.' },
    { id: 'w5-h14', word: 'QUOTA', def: 'A fixed share or target amount to reach.', example: 'She met her daily reading quota before noon.' },
    { id: 'w5-h15', word: 'STOIC', def: 'Calm and steady without complaining during hardship.', example: 'He stayed stoic even when the flight was delayed.' },
    { id: 'w5-h16', word: 'VERVE', def: 'Lively energy, spirit, and enthusiasm.', example: 'The small orchestra played with contagious verve.' },
    { id: 'w5-h17', word: 'WHIMS', def: 'Playful, sudden desires or spontaneous changes of mind.', example: 'Travel is fun when you follow your whims.' },
    { id: 'w5-h18', word: 'ZESTY', def: 'Lively, spirited, or having a bright citrus tang.', example: 'The salad had a zesty lime dressing.' },
  ],
};

const BASE_GUESS_WHO_BOARDS = [
  {
    id: 'animals',
    title: 'Animals',
    promptHint: 'Ask about size, habitat, legs, diet, or sound!',
    starters: [
      'Does it live in water?',
      'Can it fly?',
      'Is it bigger than a dog?',
      'Does it have four legs?',
      'Is it usually kept as a pet?',
      'Does it live in hot places?',
    ],
    items: [
      { id: 'an-1', word: 'Dolphin', def: 'An intelligent sea mammal known for leaping and clicking sounds.', example: 'A playful dolphin swam alongside the boat.' },
      { id: 'an-2', word: 'Elephant', def: 'The largest land animal, with a long trunk and big ears.', example: 'The elephant used its trunk to grab leaves.' },
      { id: 'an-3', word: 'Penguin', def: 'A black-and-white seabird that swims well but cannot fly.', example: 'Penguins waddle across the icy shore.' },
      { id: 'an-4', word: 'Eagle', def: 'A powerful bird of prey with sharp eyesight and wide wings.', example: 'An eagle circled high above the valley.' },
      { id: 'an-5', word: 'Camel', def: 'A tall desert animal with humps that travels far without water.', example: 'Camels are suited to sandy, dry climates.' },
      { id: 'an-6', word: 'Frog', def: 'A small amphibian with strong hind legs that hops near ponds.', example: 'A green frog rested on the lily pad.' },
      { id: 'an-7', word: 'Owl', def: 'A quiet night bird with large eyes and a round face.', example: 'We heard an owl hooting in the dark woods.' },
      { id: 'an-8', word: 'Cat', def: 'A nimble, independent furry pet that purrs and climbs.', example: 'The cat curled up in a patch of sunlight.' },
      { id: 'an-9', word: 'Shark', def: 'A fast ocean fish with fins and rows of sharp teeth.', example: 'Sharks have lived in Earth’s oceans for millions of years.' },
      { id: 'an-10', word: 'Horse', def: 'A strong, fast four-legged animal people ride on farms and trails.', example: 'The brown horse galloped across the meadow.' },
      { id: 'an-11', word: 'Butterfly', def: 'A delicate flying insect with colorful patterned wings.', example: 'An orange butterfly landed on the lavender.' },
      { id: 'an-12', word: 'Bear', def: 'A large, heavy forest mammal with thick fur that sleeps in winter.', example: 'Bears love eating wild berries in autumn.' },
      { id: 'an-13', word: 'Turtle', def: 'A slow reptile protected by a hard shell on its back.', example: 'The sea turtle glided gracefully past the coral.' },
      { id: 'an-14', word: 'Fox', def: 'A clever wild canine with pointed ears and a bushy tail.', example: 'A red fox darted silently across the trail.' },
      { id: 'an-15', word: 'Bee', def: 'A small striped flying insect that makes honey and helps flowers.', example: 'Busy bees buzzed around the blooming clover.' },
      { id: 'an-16', word: 'Giraffe', def: 'The tallest land animal, with a very long neck and spotted coat.', example: 'A giraffe reached the highest acacia branches.' },
    ],
  },
  {
    id: 'objects',
    title: 'Everyday Objects',
    promptHint: 'Ask where you keep it, what it is made of, or if it uses power!',
    starters: [
      'Does it use electricity?',
      'Can it fit in your pocket?',
      'Do you usually find it in a kitchen?',
      'Is it made mostly of metal or glass?',
      'Do you use it every day?',
      'Do you take it outside with you?',
    ],
    items: [
      { id: 'ob-1', word: 'Kettle', def: 'A pot or appliance used to boil water for tea or coffee.', example: 'Put the kettle on — guests are arriving.' },
      { id: 'ob-2', word: 'Watch', def: 'A small timepiece worn around your wrist.', example: 'He glanced at his watch before boarding.' },
      { id: 'ob-3', word: 'Backpack', def: 'A bag carried on your shoulders with two straps.', example: 'She packed her laptop and sweater in her backpack.' },
      { id: 'ob-4', word: 'Lamp', def: 'A device that gives off light on a desk or bedside table.', example: 'Turn on the reading lamp — it is getting dusk.' },
      { id: 'ob-5', word: 'Scissors', def: 'A hand tool with two blades used for cutting paper or cloth.', example: 'Pass me the scissors to wrap this present.' },
      { id: 'ob-6', word: 'Key', def: 'A small shaped piece of metal used to unlock a door or lock.', example: 'Do not forget your house key on the counter.' },
      { id: 'ob-7', word: 'Headphones', def: 'A wearable pair of small speakers for listening privately.', example: 'She wore headphones on the noisy bus.' },
      { id: 'ob-8', word: 'Blanket', def: 'A soft woven cover that keeps you warm in bed or on a sofa.', example: 'Grab a warm blanket for movie night.' },
      { id: 'ob-9', word: 'Spoon', def: 'A small utensil with a shallow bowl for eating soup or stirring.', example: 'Stir the honey into your tea with a spoon.' },
      { id: 'ob-10', word: 'Notebook', def: 'A bound pad of blank or lined paper for writing ideas.', example: 'He keeps a pocket notebook for new English words.' },
      { id: 'ob-11', word: 'Sunglasses', def: 'Tinted glasses worn to shield your eyes from bright sunlight.', example: 'Driving west at sunset is easier with sunglasses.' },
      { id: 'ob-12', word: 'Toaster', def: 'A small kitchen machine that browns slices of bread.', example: 'Warm toast popped up from the toaster.' },
      { id: 'ob-13', word: 'Broom', def: 'A long-handled brush used to sweep dust off floors.', example: 'Use the broom to sweep up the crumbs.' },
      { id: 'ob-14', word: 'Candle', def: 'A stick of wax with a wick that burns to give soft light.', example: 'A vanilla candle glowed on the dinner table.' },
      { id: 'ob-15', word: 'Wallet', def: 'A flat folding case for holding cash and cards.', example: 'He checked his pocket to be sure his wallet was there.' },
      { id: 'ob-16', word: 'Mug', def: 'A sturdy cup with a handle, usually for hot drinks.', example: 'Nothing beats a big mug of cocoa in winter.' },
    ],
  },
  {
    id: 'jobs',
    title: 'Jobs & Roles',
    promptHint: 'Ask if they wear a uniform, work indoors, help people, or travel!',
    starters: [
      'Do they usually work indoors?',
      'Do they wear a uniform?',
      'Do they work with food or nature?',
      'Do they help sick or hurt people?',
      'Is it a creative or artistic job?',
      'Do they travel a lot for work?',
    ],
    items: [
      { id: 'jb-1', word: 'Chef', def: 'A skilled professional cook who prepares restaurant dishes.', example: 'The chef tasted the sauce before serving.' },
      { id: 'jb-2', word: 'Pilot', def: 'A trained person who flies airplanes or helicopters.', example: 'The pilot welcomed passengers over the intercom.' },
      { id: 'jb-3', word: 'Teacher', def: 'Someone who helps students learn new skills and subjects.', example: 'Our English teacher makes every lesson fun.' },
      { id: 'jb-4', word: 'Doctor', def: 'A medical professional who treats illnesses and injuries.', example: 'The doctor recommended plenty of water and rest.' },
      { id: 'jb-5', word: 'Architect', def: 'A designer who plans buildings and spaces.', example: 'The architect sketched a sunlit library.' },
      { id: 'jb-6', word: 'Firefighter', def: 'A trained rescuer who puts out fires and helps in emergencies.', example: 'Firefighters arrived within minutes.' },
      { id: 'jb-7', word: 'Baker', def: 'Someone who makes bread, pastries, and cakes.', example: 'The baker starts kneading dough before sunrise.' },
      { id: 'jb-8', word: 'Musician', def: 'A person who composes or performs music professionally.', example: 'The street musician played a cheerful tune.' },
      { id: 'jb-9', word: 'Farmer', def: 'Someone who grows crops or raises animals on the land.', example: 'Local farmers bring fresh peaches to the market.' },
      { id: 'jb-10', word: 'Detective', def: 'An investigator who gathers clues to solve mysteries.', example: 'The detective noticed a footprint near the gate.' },
      { id: 'jb-11', word: 'Dentist', def: 'A specialist who cares for teeth and gums.', example: 'Visiting the dentist twice a year keeps teeth healthy.' },
      { id: 'jb-12', word: 'Astronaut', def: 'A person trained to travel and work in outer space.', example: 'The astronaut floated inside the space station.' },
      { id: 'jb-13', word: 'Photographer', def: 'Someone who captures art or stories with a camera.', example: 'The photographer waited for the golden sunset light.' },
      { id: 'jb-14', word: 'Librarian', def: 'A specialist who organizes books and helps people find information.', example: 'The librarian recommended a wonderful mystery novel.' },
      { id: 'jb-15', word: 'Mechanic', def: 'A technician who repairs cars, engines, and machines.', example: 'The mechanic fixed the noisy brake in an hour.' },
      { id: 'jb-16', word: 'Journalist', def: 'A writer or reporter who investigates and shares news.', example: 'The journalist interviewed residents after the festival.' },
    ],
  },
  {
    id: 'places',
    title: 'Places Around Us',
    promptHint: 'Ask if it is outdoors, noisy, free to enter, or visited on vacation!',
    starters: [
      'Is it mostly outdoors?',
      'Do you need to pay to enter?',
      'Is it usually quiet there?',
      'Can you buy food or drinks there?',
      'Do people go there for travel?',
      'Can you find one in almost every town?',
    ],
    items: [
      { id: 'pl-1', word: 'Airport', def: 'A busy hub where airplanes take off and land.', example: 'Arrive at the airport two hours before international flights.' },
      { id: 'pl-2', word: 'Museum', def: 'A building that displays art, history, or science collections.', example: 'We spent a rainy Sunday inside the art museum.' },
      { id: 'pl-3', word: 'Beach', def: 'A sandy or pebbly shore beside the ocean or a lake.', example: 'Children built a sandcastle on the beach.' },
      { id: 'pl-4', word: 'Cafe', def: 'A cozy small shop serving coffee, tea, and light snacks.', example: 'Let’s meet at the corner cafe at four.' },
      { id: 'pl-5', word: 'Hospital', def: 'A large medical center where patients receive care.', example: 'Nurses work day and night at the city hospital.' },
      { id: 'pl-6', word: 'Cinema', def: 'A theater with a big screen where people watch films.', example: 'We bought popcorn at the cinema.' },
      { id: 'pl-7', word: 'Park', def: 'A public green area with trees, paths, and benches.', example: 'Joggers love the shaded trail in the park.' },
      { id: 'pl-8', word: 'Station', def: 'A stopping place where trains or buses pick up passengers.', example: 'The train station clock chimed six.' },
      { id: 'pl-9', word: 'Market', def: 'An open area or hall where vendors sell fresh goods.', example: 'The Saturday market is full of bright flowers.' },
      { id: 'pl-10', word: 'Mountain', def: 'A towering natural rise of rock and earth.', example: 'Snow stayed on the mountain peak until June.' },
      { id: 'pl-11', word: 'Hotel', def: 'A place offering rooms for travelers to stay overnight.', example: 'Our hotel window overlooked the harbor.' },
      { id: 'pl-12', word: 'Stadium', def: 'A huge open or covered arena for sports and concerts.', example: 'The stadium roared when the goal went in.' },
      { id: 'pl-13', word: 'Forest', def: 'A large area thickly covered with trees and wildlife.', example: 'Sunlight filtered through the tall forest canopy.' },
      { id: 'pl-14', word: 'Bookshop', def: 'A cozy store that sells new or secondhand books.', example: 'I always lose track of time in a good bookshop.' },
      { id: 'pl-15', word: 'Harbor', def: 'A sheltered section of coast where boats anchor safely.', example: 'Fishing boats returned to the harbor at dusk.' },
      { id: 'pl-16', word: 'Castle', def: 'A historic fortified stone residence with towers and walls.', example: 'An old stone castle stood above the river bend.' },
    ],
  },
];

export const WORD_GRID_POOL = {
  easy: [
    { word: 'Sun', def: 'The star that warms Earth and lights the day.', example: 'The morning sun warmed the balcony.' },
    { word: 'Rain', def: 'Water falling in drops from clouds.', example: 'Gentle rain tapped on the window.' },
    { word: 'Ocean', def: 'A massive body of salt water.', example: 'Ships sailed across the calm ocean.' },
    { word: 'Apple', def: 'A sweet, crisp orchard fruit.', example: 'He sliced an apple for a snack.' },
    { word: 'Key', def: 'A metal piece that opens a lock.', example: 'She found the spare key under the mat.' },
    { word: 'Crown', def: 'A jeweled headpiece worn by royalty.', example: 'The museum displayed an ancient gold crown.' },
    { word: 'Train', def: 'A railway vehicle carrying passengers.', example: 'The express train glides smoothly.' },
    { word: 'Book', def: 'Bound printed pages to read.', example: 'This short book is great for English practice.' },
    { word: 'Fire', def: 'Hot glowing flames that give warmth.', example: 'They sat by the cozy fire.' },
    { word: 'Snow', def: 'Soft white ice crystals falling in winter.', example: 'Fresh snow covered the quiet street.' },
    { word: 'Star', def: 'A distant glowing sun in the night sky.', example: 'We spotted the brightest star above the hill.' },
    { word: 'Bridge', def: 'A structure spanning water or a gap.', example: 'Walk across the stone bridge to reach town.' },
    { word: 'Ship', def: 'A large vessel that travels across the sea.', example: 'The cargo ship entered the harbor.' },
    { word: 'Clock', def: 'An instrument that measures and shows time.', example: 'The wall clock ticked softly.' },
    { word: 'Garden', def: 'A tended plot of flowers, herbs, or vegetables.', example: 'Mint and basil grow in her garden.' },
    { word: 'Music', def: 'Melodic sound played or sung.', example: 'Soft music drifted from the cafe.' },
    { word: 'Cloud', def: 'Visible moisture floating high in the air.', example: 'That fluffy cloud looks like a whale.' },
    { word: 'Map', def: 'A drawing showing roads, rivers, and places.', example: 'Check the paper map before hiking.' },
    { word: 'Bird', def: 'A feathered animal that usually flies.', example: 'A blue bird sang on the fence.' },
    { word: 'Bread', def: 'A staple food baked from dough.', example: 'Nothing smells better than fresh bread.' },
    { word: 'Door', def: 'A hinged panel that opens an entrance.', example: 'Please close the front door gently.' },
    { word: 'Glass', def: 'Transparent material for windows and cups.', example: 'Rain beaded on the clear glass.' },
    { word: 'Gold', def: 'A precious shiny yellow metal.', example: 'Autumn leaves turned pure gold.' },
    { word: 'River', def: 'A natural flowing stream of freshwater.', example: 'Canoes drifted down the river.' },
  ],
  medium: [
    { word: 'Anchor', def: 'A heavy hook dropped to keep a ship in place.', example: 'The crew lowered the anchor in the bay.' },
    { word: 'Compass', def: 'A magnetic guide showing north.', example: 'A pocket compass helps in dense fog.' },
    { word: 'Lantern', def: 'A portable lamp inside a protective frame.', example: 'Paper lanterns lit the night festival.' },
    { word: 'Echo', def: 'A sound bounced back from a surface.', example: 'Her shout returned as a clear echo.' },
    { word: 'Marble', def: 'Smooth polished stone, or a small glass sphere.', example: 'Cool marble steps led to the hall.' },
    { word: 'Velvet', def: 'A rich fabric with a very soft pile.', example: 'The theater seats were deep red velvet.' },
    { word: 'Shadow', def: 'A dark shape cast when light is blocked.', example: 'Long evening shadows stretched across the yard.' },
    { word: 'Harbor', def: 'A sheltered port for boats and ships.', example: 'Lights twinkled along the quiet harbor.' },
    { word: 'Feather', def: 'A light plume growing on a bird.', example: 'A soft feather drifted onto the path.' },
    { word: 'Summit', def: 'The very top peak of a mountain.', example: 'They reached the windy summit at noon.' },
    { word: 'Sparks', def: 'Tiny glowing flecks of fire or sudden energy.', example: 'Bright sparks rose from the campfire.' },
    { word: 'Ticket', def: 'A pass granting entry or travel.', example: 'Keep your train ticket handy.' },
    { word: 'Pocket', def: 'A small pouch sewn into clothing.', example: 'He slipped the coin into his coat pocket.' },
    { word: 'Canvas', def: 'Strong woven cloth used for sails or painting.', example: 'She sketched mountains onto the blank canvas.' },
    { word: 'Signal', def: 'A gesture, light, or sign sending a message.', example: 'The green signal means go.' },
    { word: 'Island', def: 'Land completely surrounded by water.', example: 'A ferry connects the small island to the mainland.' },
    { word: 'Riddle', def: 'A playful puzzle worded to test wit.', example: 'That short riddle stumped both of us.' },
    { word: 'Mirror', def: 'A reflective surface showing your image.', example: 'The still lake acted like a mirror.' },
    { word: 'Journey', def: 'A trip from one place to another.', example: 'Every great journey begins with one step.' },
    { word: 'Orchard', def: 'A field planted with fruit trees.', example: 'We picked apples at the hillside orchard.' },
    { word: 'Crystal', def: 'A clear, geometric mineral or sparkling glass.', example: 'The mountain stream was crystal clear.' },
    { word: 'Breeze', def: 'A light, refreshing gentle wind.', example: 'An ocean breeze cooled the afternoon.' },
    { word: 'Ribbon', def: 'A narrow strip of cloth used for tying.', example: 'She tied a blue ribbon around the gift.' },
    { word: 'Theatre', def: 'A hall where live plays or performances happen.', example: 'The small neighborhood theatre was packed.' },
  ],
  hard: [
    { word: 'Prism', def: 'A glass shape that splits white light into a rainbow.', example: 'A tiny prism cast colors on the wall.' },
    { word: 'Mirage', def: 'An optical illusion caused by heated air.', example: 'The distant pool on the road was a mirage.' },
    { word: 'Cipher', def: 'A secret method of writing coded messages.', example: 'They cracked the simple letter cipher.' },
    { word: 'Mosaic', def: 'Artwork assembled from many tiny colored tiles.', example: 'The courtyard featured a geometric mosaic.' },
    { word: 'Solstice', def: 'The longest or shortest day of sunlight in the year.', example: 'People gathered to watch the summer solstice.' },
    { word: 'Alchemy', def: 'Old chemistry seeking to transform ordinary things into gold.', example: 'Good cooking feels like kitchen alchemy.' },
    { word: 'Pendulum', def: 'A hanging weight swinging steadily back and forth.', example: 'The brass pendulum kept exact rhythm.' },
    { word: 'Labyrinth', def: 'A complex winding maze of paths.', example: 'Old alleyways formed a charming labyrinth.' },
    { word: 'Catalyst', def: 'Something that sparks quick change or progress.', example: 'Curiosity is a powerful catalyst for learning.' },
    { word: 'Chronicle', def: 'A written record of events in time order.', example: 'Her travel notebook became a vivid chronicle.' },
    { word: 'Obsidian', def: 'Dark shiny volcanic glass.', example: 'Polished obsidian gleamed like night.' },
    { word: 'Harmony', def: 'Pleasant balance of sounds, colors, or people.', example: 'Their voices blended in warm harmony.' },
    { word: 'Overture', def: 'An opening musical piece introducing a larger work.', example: 'The lively overture set a joyful mood.' },
    { word: 'Equinox', def: 'A day when daylight and night are nearly equal.', example: 'Spring begins around the March equinox.' },
    { word: 'Relic', def: 'A treasured object surviving from an earlier age.', example: 'The brass astrolabe was a maritime relic.' },
    { word: 'Horizon', def: 'The distant line where earth and sky meet.', example: 'Sails vanished over the misty horizon.' },
    { word: 'Paradox', def: 'A puzzling truth that seems to contradict itself.', example: 'Less can feel like more — a classic paradox.' },
    { word: 'Zephyr', def: 'A soft, mild west breeze.', example: 'A cool zephyr rustled the olive trees.' },
    { word: 'Archive', def: 'A curated collection of historical documents.', example: 'Old maps rested safely in the city archive.' },
    { word: 'Talisman', def: 'A small charm believed to bring good fortune.', example: 'He carried a smooth pebble as a talisman.' },
    { word: 'Monolith', def: 'A massive single upright block of stone.', example: 'A tall monolith stood alone on the moor.' },
    { word: 'Vortex', def: 'A swirling spiral of wind or water.', example: 'Leaves danced in a tiny autumn vortex.' },
    { word: 'Silhouette', def: 'A dark outline seen against a bright background.', example: 'Pine silhouettes stood sharp against the sunset.' },
    { word: 'Epilogue', def: 'A short closing section at the end of a story.', example: 'The gentle epilogue tied every thread together.' },
  ],
};

export const BLUFF_CARDS = [
  {
    value: 1,
    name: 'Scout',
    count: 5,
    short: 'Guess your friend’s card (2–8). If right, you win the round!',
    def: 'A person sent ahead to gather information or spot clues.',
    example: 'The sharp-eyed scout spotted the hidden trail.',
  },
  {
    value: 2,
    name: 'Spy',
    count: 2,
    short: 'Secretly peek at your friend’s card.',
    def: 'Someone who quietly observes secrets without being noticed.',
    example: 'A clever spy reads every small hint.',
  },
  {
    value: 3,
    name: 'Duelist',
    count: 2,
    short: 'Compare cards with your friend — higher number wins the round!',
    def: 'A challenger who tests their strength face-to-face.',
    example: 'The calm duelist trusted her instincts.',
  },
  {
    value: 4,
    name: 'Shield',
    count: 2,
    short: 'Protect yourself from your friend’s next card effect.',
    def: 'A barrier that guards you from incoming attacks.',
    example: 'A sturdy shield kept him safe for one turn.',
  },
  {
    value: 5,
    name: 'Courier',
    count: 2,
    short: 'Choose a player (friend or yourself) to discard and draw a new card.',
    def: 'A messenger who delivers packages or urgent swaps.',
    example: 'The courier brought a fresh envelope at noon.',
  },
  {
    value: 6,
    name: 'Trickster',
    count: 1,
    short: 'Swap your remaining card with your friend’s card!',
    def: 'A playful schemer who loves clever switches and surprises.',
    example: 'The trickster swapped the two cups in a blink.',
  },
  {
    value: 7,
    name: 'Noble',
    count: 1,
    short: 'High value (7). Must be played if held with Trickster (6) or Courier (5).',
    def: 'A high-ranking person of pride and honor.',
    example: 'The noble refused to linger beside a trickster.',
  },
  {
    value: 8,
    name: 'Crown',
    count: 1,
    short: 'Highest card (8)! Hold it to win — but if you ever discard it, you lose!',
    def: 'The royal symbol of victory and top rank.',
    example: 'Protecting the crown is the hardest part of the game.',
  },
];

export const GUESS_WHO_BOARDS = [...BASE_GUESS_WHO_BOARDS, ...EXTRA_GUESS_WHO_BOARDS].map(
  (board) => {
    const extras = EXTRA_GUESS_WHO_ITEMS_BY_BOARD[board.id] || [];
    return {
      ...board,
      items: dedupeByWord([...board.items, ...extras]),
    };
  }
);

function dedupeByWord(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = String(item?.word || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const ALL_FIVE_LETTER_WORDS = dedupeByWord([
  ...FIVE_LETTER_WORDS.easy.map((item) => ({ ...item, level: 'A1–A2' })),
  ...FIVE_LETTER_WORDS.medium.map((item) => ({ ...item, level: 'B1–B2' })),
  ...FIVE_LETTER_WORDS.hard.map((item) => ({ ...item, level: 'C1' })),
  ...EXTRA_FIVE_LETTER_WORDS,
]);

export const ALL_WORD_GRID_WORDS = dedupeByWord([
  ...WORD_GRID_POOL.easy.map((item) => ({ ...item, level: 'A1–A2' })),
  ...WORD_GRID_POOL.medium.map((item) => ({ ...item, level: 'B1–B2' })),
  ...WORD_GRID_POOL.hard.map((item) => ({ ...item, level: 'C1' })),
  ...EXTRA_WORD_GRID_WORDS,
]);

function secureRandomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = secureRandomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
