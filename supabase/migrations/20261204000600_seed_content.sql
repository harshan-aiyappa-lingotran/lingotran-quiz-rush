-- =============================================================================
-- QuizRush — built-in game modes and ready-made packs
-- -----------------------------------------------------------------------------
-- Content lives in a migration (not seed.sql) so production gets it too.
-- Built-in packs have owner_id = null; hosts can duplicate them to edit.
-- Re-running is safe: modes upsert, packs/questions use fixed ids.
-- =============================================================================

insert into public.game_modes (id, name, tagline, description, engine, priority, default_settings, sort_order) values
  ('would-you-rather', 'Would You Rather?', 'Two choices. One room. Endless debate.', 'Players pick between two dilemmas and watch the room split in real time. No right answers — just great conversations.', 'poll', 1, '{"rounds": 8, "duration_seconds": 20, "leaderboard": "end"}'::jsonb, 1),
  ('this-or-that', 'This or That', 'Fast picks. Instant vibes.', 'Rapid-fire A/B choices with a ticking clock. Discover what your group has in common in seconds.', 'poll', 1, '{"rounds": 12, "duration_seconds": 10, "read_seconds": 2, "leaderboard": "end"}'::jsonb, 2),
  ('two-truths-and-a-lie', 'Two Truths and a Lie', 'Spot the fib. Fool your friends.', 'Everyone writes three statements about themselves — one is a lie. The room votes, then the truth comes out.', 'lie', 1, '{"duration_seconds": 30, "rounds": 15, "submission_seconds": 180}'::jsonb, 3),
  ('rapid-fire', 'Rapid Fire', 'Think fast. Score big.', 'Multiple-choice questions against the clock. Correct answers score, quick answers score more.', 'quiz', 1, '{"rounds": 10, "duration_seconds": 20, "leaderboard": "after_reveal"}'::jsonb, 4),
  ('who-am-i', 'Who Am I?', 'Clue by clue, crack the identity.', 'Clues unlock one at a time. Guess early for bonus points — but you only get a few tries.', 'clues', 2, '{"rounds": 6, "duration_seconds": 45}'::jsonb, 5),
  ('guess-the-emoji', 'Guess the Emoji', 'Decode the emoji. Type the answer.', 'A string of emoji hides a movie, phrase or idiom. Type your guess — speed earns bonus points.', 'guess', 2, '{"rounds": 10, "duration_seconds": 30}'::jsonb, 6)
on conflict (id) do update set
  name = excluded.name, tagline = excluded.tagline, description = excluded.description,
  engine = excluded.engine, priority = excluded.priority,
  default_settings = excluded.default_settings, sort_order = excluded.sort_order;

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000001', 'would-you-rather', null, 'Team Spirit', 'Light-hearted dilemmas for colleagues, offsites and workshops.', 'Corporate', 'easy', '💼')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000001';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000001', 1, 'question', '{"option_a": "Have a four-day work week", "option_b": "Work from anywhere in the world", "emoji_a": "📅", "emoji_b": "🌍"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 2, 'question', '{"option_a": "Never attend another meeting", "option_b": "Never write another email", "emoji_a": "🗓️", "emoji_b": "📧"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 3, 'question', '{"option_a": "Present to the CEO with no slides", "option_b": "Present with slides but no rehearsal", "emoji_a": "🎤", "emoji_b": "🖥️"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 4, 'question', '{"option_a": "Have a robot assistant", "option_b": "Have a personal chef at work", "emoji_a": "🤖", "emoji_b": "👩‍🍳"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 5, 'question', '{"option_a": "Always be 10 minutes early", "option_b": "Always be 5 minutes late", "emoji_a": "⏰", "emoji_b": "🐢"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 6, 'question', '{"option_a": "Work in a treehouse office", "option_b": "Work in an underwater office", "emoji_a": "🌳", "emoji_b": "🐠"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 7, 'question', '{"option_a": "Swap jobs with your manager for a day", "option_b": "Swap jobs with the newest hire for a week", "emoji_a": "🔄", "emoji_b": "🌱"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 8, 'question', '{"option_a": "Unlimited coffee", "option_b": "Unlimited snacks", "emoji_a": "☕", "emoji_b": "🍪"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 9, 'question', '{"option_a": "Speak every language fluently", "option_b": "Talk to animals", "emoji_a": "🗣️", "emoji_b": "🐶"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000001', 10, 'question', '{"option_a": "Have a team karaoke night", "option_b": "Have a team escape room", "emoji_a": "🎤", "emoji_b": "🔐"}'::jsonb, '{}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000002', 'would-you-rather', null, 'Classroom Classics', 'Fun, safe dilemmas for students and classrooms.', 'Students', 'easy', '🎒')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000002';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000002', 1, 'question', '{"option_a": "Be able to fly", "option_b": "Be invisible", "emoji_a": "🦅", "emoji_b": "👻"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 2, 'question', '{"option_a": "Have homework every day", "option_b": "Have one big test every week", "emoji_a": "📚", "emoji_b": "📝"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 3, 'question', '{"option_a": "Live in a castle", "option_b": "Live in a spaceship", "emoji_a": "🏰", "emoji_b": "🚀"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 4, 'question', '{"option_a": "Only eat pizza forever", "option_b": "Never eat pizza again", "emoji_a": "🍕", "emoji_b": "🚫"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 5, 'question', '{"option_a": "Time travel to the past", "option_b": "Time travel to the future", "emoji_a": "🦕", "emoji_b": "🛸"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 6, 'question', '{"option_a": "Have a pet dragon", "option_b": "Have a pet unicorn", "emoji_a": "🐉", "emoji_b": "🦄"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 7, 'question', '{"option_a": "Be the best at sports", "option_b": "Be the best at music", "emoji_a": "⚽", "emoji_b": "🎸"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 8, 'question', '{"option_a": "Read minds", "option_b": "See the future", "emoji_a": "🧠", "emoji_b": "🔮"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 9, 'question', '{"option_a": "Learn every language instantly", "option_b": "Play every instrument instantly", "emoji_a": "🌐", "emoji_b": "🎹"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000002', 10, 'question', '{"option_a": "Have summer all year", "option_b": "Have winter all year", "emoji_a": "☀️", "emoji_b": "❄️"}'::jsonb, '{}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000003', 'this-or-that', null, 'Quick Picks', 'Speedy everyday choices to warm up any room.', 'General', 'easy', '⚡')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000003';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000003', 1, 'question', '{"option_a": "Coffee", "option_b": "Tea", "emoji_a": "☕", "emoji_b": "🍵"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 2, 'question', '{"option_a": "Beach", "option_b": "Mountains", "emoji_a": "🏖️", "emoji_b": "🏔️"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 3, 'question', '{"option_a": "Cats", "option_b": "Dogs", "emoji_a": "🐱", "emoji_b": "🐶"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 4, 'question', '{"option_a": "Sunrise", "option_b": "Sunset", "emoji_a": "🌅", "emoji_b": "🌇"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 5, 'question', '{"option_a": "Books", "option_b": "Movies", "emoji_a": "📖", "emoji_b": "🎬"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 6, 'question', '{"option_a": "Sweet", "option_b": "Savoury", "emoji_a": "🍰", "emoji_b": "🥨"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 7, 'question', '{"option_a": "City break", "option_b": "Road trip", "emoji_a": "🏙️", "emoji_b": "🚗"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 8, 'question', '{"option_a": "Early bird", "option_b": "Night owl", "emoji_a": "🐦", "emoji_b": "🦉"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 9, 'question', '{"option_a": "Text", "option_b": "Call", "emoji_a": "💬", "emoji_b": "📞"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 10, 'question', '{"option_a": "Pizza", "option_b": "Burger", "emoji_a": "🍕", "emoji_b": "🍔"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 11, 'question', '{"option_a": "Summer", "option_b": "Winter", "emoji_a": "☀️", "emoji_b": "❄️"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000003', 12, 'question', '{"option_a": "Podcasts", "option_b": "Music", "emoji_a": "🎙️", "emoji_b": "🎧"}'::jsonb, '{}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000004', 'this-or-that', null, 'Work Style', 'How does your team like to work? Find out fast.', 'Corporate', 'easy', '🧩')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000004';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000004', 1, 'question', '{"option_a": "Office", "option_b": "Remote", "emoji_a": "🏢", "emoji_b": "🏡"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 2, 'question', '{"option_a": "Plan everything", "option_b": "Go with the flow", "emoji_a": "🗂️", "emoji_b": "🌊"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 3, 'question', '{"option_a": "Big picture", "option_b": "Fine details", "emoji_a": "🔭", "emoji_b": "🔬"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 4, 'question', '{"option_a": "Slack message", "option_b": "Quick call", "emoji_a": "💬", "emoji_b": "📞"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 5, 'question', '{"option_a": "Morning focus", "option_b": "Afternoon focus", "emoji_a": "🌤️", "emoji_b": "🌙"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 6, 'question', '{"option_a": "Whiteboard", "option_b": "Spreadsheet", "emoji_a": "🖍️", "emoji_b": "📊"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 7, 'question', '{"option_a": "Lead the meeting", "option_b": "Take the notes", "emoji_a": "🎙️", "emoji_b": "📝"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 8, 'question', '{"option_a": "Headphones on", "option_b": "Open chat", "emoji_a": "🎧", "emoji_b": "🗣️"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 9, 'question', '{"option_a": "To-do list", "option_b": "Calendar blocks", "emoji_a": "✅", "emoji_b": "📆"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000004', 10, 'question', '{"option_a": "Team lunch", "option_b": "Team game", "emoji_a": "🥗", "emoji_b": "🎲"}'::jsonb, '{}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000005', 'two-truths-and-a-lie', null, 'World Wonders', 'Ready-made statements for when the room is shy. Players can also write their own.', 'General', 'medium', '🌍')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000005';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000005', 1, 'question', '{"statements": ["Octopuses have three hearts.", "Bananas grow on trees.", "Honey never spoils."]}'::jsonb, '{"lie_index": 1}'::jsonb, 'Banana plants are giant herbs, not trees.'),
  ('00000000-0000-4000-8000-000000000005', 2, 'question', '{"statements": ["The Eiffel Tower grows taller in summer.", "Venus spins in the opposite direction to most planets.", "The Great Wall of China is easily visible from the Moon."]}'::jsonb, '{"lie_index": 2}'::jsonb, 'It is far too narrow to see from the Moon with the naked eye.'),
  ('00000000-0000-4000-8000-000000000005', 3, 'question', '{"statements": ["Sharks existed before trees.", "A group of flamingos is called a ''flamboyance''.", "Goldfish have a three-second memory."]}'::jsonb, '{"lie_index": 2}'::jsonb, 'Goldfish can remember things for months.'),
  ('00000000-0000-4000-8000-000000000005', 4, 'question', '{"statements": ["There are more than 7,000 languages spoken today.", "Papua New Guinea has over 800 languages.", "English has the most native speakers in the world."]}'::jsonb, '{"lie_index": 2}'::jsonb, 'Mandarin Chinese has the most native speakers.'),
  ('00000000-0000-4000-8000-000000000005', 5, 'question', '{"statements": ["Some metals explode when dropped in water.", "Lightning never strikes the same place twice.", "A day on Venus is longer than its year."]}'::jsonb, '{"lie_index": 1}'::jsonb, 'Lightning often strikes the same place — tall buildings get hit many times a year.'),
  ('00000000-0000-4000-8000-000000000005', 6, 'question', '{"statements": ["The word ''alphabet'' comes from the first two Greek letters.", "Shakespeare is credited with the first recorded use of the word ''bedroom''.", "The dot over a lowercase ''i'' is called a ''twinkle''."]}'::jsonb, '{"lie_index": 2}'::jsonb, 'It is called a ''tittle''.');

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000006', 'rapid-fire', null, 'Lingotran Staffroom Icebreakers', 'Riddles and language puzzles for teachers and trainers — with discussion breaks to get the staffroom talking.', 'Language Teaching', 'mixed', '🎓')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000006';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000006', 1, 'question', '{"prompt": "I have countries and cities, but no people. What am I?", "options": ["A passport", "A dictionary", "A map"]}'::jsonb, '{"correct": 2}'::jsonb, 'A map shows countries and cities — but nobody lives on it!'),
  ('00000000-0000-4000-8000-000000000006', 2, 'question', '{"prompt": "You''ve said “the students” three times. I step in as “they.” What am I?", "options": ["A pronoun", "An adjective", "An article"]}'::jsonb, '{"correct": 0}'::jsonb, 'Pronouns replace nouns so we don''t repeat ourselves.'),
  ('00000000-0000-4000-8000-000000000006', 3, 'question', '{"prompt": "I look familiar in another language, but my meaning is different. In French, “coin” means “corner,” not money. What am I?", "options": ["A loanword", "A synonym", "A false friend"]}'::jsonb, '{"correct": 2}'::jsonb, 'False friends look alike across languages but mean different things.'),
  ('00000000-0000-4000-8000-000000000006', 4, 'question', '{"prompt": "It''s yours, but other people say it more than you do. What is it?", "options": ["Your name", "Your favourite word", "Your phone number"]}'::jsonb, '{"correct": 0}'::jsonb, 'Everyone else uses your name far more than you do.'),
  ('00000000-0000-4000-8000-000000000006', 5, 'question', '{"prompt": "I have a spine but no bones. What am I?", "options": ["A pencil", "A book", "A chair"]}'::jsonb, '{"correct": 1}'::jsonb, 'A book''s spine holds its pages together.'),
  ('00000000-0000-4000-8000-000000000006', 6, 'question', '{"prompt": "A student understands me when they hear me, but can''t think of me when it''s their turn to speak. What kind of vocabulary am I?", "options": ["Active vocabulary", "Technical vocabulary", "Passive vocabulary"]}'::jsonb, '{"correct": 2}'::jsonb, 'Passive vocabulary is recognised when heard or read, but not yet produced.'),
  ('00000000-0000-4000-8000-000000000006', 7, 'question', '{"prompt": "Longer or shorter? Which five-letter word becomes shorter when you add two letters?", "options": ["Small", "Brief", "Short"], "visual": "📏 ⬜⬜"}'::jsonb, '{"correct": 2}'::jsonb, 'Add “er” to “short” and you get “shorter”!'),
  ('00000000-0000-4000-8000-000000000006', 8, 'discussion', '{"prompt": "What is harder: teaching a language or getting students to actually practise it?"}'::jsonb, '{}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000006', 9, 'discussion', '{"prompt": "Make the staffroom laugh! Share a funny expression from a language you teach. Give the literal translation first — let everyone guess what it really means.", "example": "In French, “donner sa langue au chat” literally means “to give your tongue to the cat.” Any guesses?"}'::jsonb, '{"reveal": "“Donner sa langue au chat” means “I give up” — what you say when you can''t guess the answer."}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000007', 'rapid-fire', null, 'Words & Languages', 'Fun facts about the languages of the world.', 'Languages', 'medium', '🌐')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000007';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000007', 1, 'question', '{"prompt": "Which language has the most native speakers?", "options": ["English", "Spanish", "Mandarin Chinese", "Hindi"]}'::jsonb, '{"correct": 2}'::jsonb, 'Mandarin has over 900 million native speakers.'),
  ('00000000-0000-4000-8000-000000000007', 2, 'question', '{"prompt": "How many letters are in the English alphabet?", "options": ["24", "26", "28", "30"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 3, 'question', '{"prompt": "Which of these is a palindrome?", "options": ["Level", "Letter", "Ladder", "Lemon"]}'::jsonb, '{"correct": 0}'::jsonb, '“Level” reads the same backwards.'),
  ('00000000-0000-4000-8000-000000000007', 4, 'question', '{"prompt": "“Bonjour” is a greeting in which language?", "options": ["Italian", "Spanish", "Portuguese", "French"]}'::jsonb, '{"correct": 3}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 5, 'question', '{"prompt": "Which script is used to write Hindi?", "options": ["Devanagari", "Cyrillic", "Hangul", "Latin"]}'::jsonb, '{"correct": 0}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 6, 'question', '{"prompt": "What do you call a word that sounds like what it describes, like “buzz”?", "options": ["Oxymoron", "Onomatopoeia", "Metaphor", "Idiom"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 7, 'question', '{"prompt": "Which country has the most official languages?", "options": ["India", "Switzerland", "Zimbabwe", "Canada"]}'::jsonb, '{"correct": 2}'::jsonb, 'Zimbabwe recognises 16 official languages.'),
  ('00000000-0000-4000-8000-000000000007', 8, 'question', '{"prompt": "“Danke” means “thank you” in…", "options": ["Dutch", "German", "Swedish", "Danish"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 9, 'question', '{"prompt": "What is the most commonly used letter in English?", "options": ["A", "T", "E", "S"]}'::jsonb, '{"correct": 2}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000007', 10, 'question', '{"prompt": "The Korean alphabet is called…", "options": ["Kanji", "Hangul", "Hiragana", "Pinyin"]}'::jsonb, '{"correct": 1}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000008', 'rapid-fire', null, 'General Knowledge Blitz', 'A quick-fire mix of science, geography and pop culture.', 'General', 'easy', '🧠')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000008';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000008', 1, 'question', '{"prompt": "What is the largest planet in our solar system?", "options": ["Earth", "Saturn", "Jupiter", "Neptune"]}'::jsonb, '{"correct": 2}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 2, 'question', '{"prompt": "How many continents are there?", "options": ["5", "6", "7", "8"]}'::jsonb, '{"correct": 2}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 3, 'question', '{"prompt": "What gas do plants absorb from the air?", "options": ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 4, 'question', '{"prompt": "Which is the longest river in the world?", "options": ["Amazon", "Nile", "Yangtze", "Ganges"]}'::jsonb, '{"correct": 1}'::jsonb, 'The Nile is usually measured as the longest, though the Amazon is close.'),
  ('00000000-0000-4000-8000-000000000008', 5, 'question', '{"prompt": "How many sides does a hexagon have?", "options": ["5", "6", "7", "8"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 6, 'question', '{"prompt": "Which planet is known as the Red Planet?", "options": ["Venus", "Mars", "Mercury", "Jupiter"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 7, 'question', '{"prompt": "What is the capital of Australia?", "options": ["Sydney", "Melbourne", "Canberra", "Perth"]}'::jsonb, '{"correct": 2}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 8, 'question', '{"prompt": "What is the boiling point of water at sea level?", "options": ["90°C", "100°C", "110°C", "120°C"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 9, 'question', '{"prompt": "Which animal is the fastest on land?", "options": ["Lion", "Cheetah", "Horse", "Greyhound"]}'::jsonb, '{"correct": 1}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000008', 10, 'question', '{"prompt": "How many minutes are in a day?", "options": ["1,240", "1,440", "1,640", "1,840"]}'::jsonb, '{"correct": 1}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000009', 'who-am-i', null, 'Famous Figures', 'Legendary people, revealed one clue at a time.', 'People', 'medium', '🕵️')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000009';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000009', 1, 'question', '{"clues": ["I was born in 1879 in Germany.", "I loved playing the violin.", "I won the Nobel Prize in Physics in 1921.", "My most famous equation is E = mc²."], "category": "Scientist"}'::jsonb, '{"answer": "Albert Einstein", "accept": ["Einstein"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000009', 2, 'question', '{"clues": ["I was born in Porbandar in 1869.", "I trained as a lawyer in London.", "I led the Salt March in 1930.", "I am often called the Father of the Nation in India."], "category": "Leader"}'::jsonb, '{"answer": "Mahatma Gandhi", "accept": ["Gandhi", "Mohandas Gandhi", "Mohandas Karamchand Gandhi"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000009', 3, 'question', '{"clues": ["I painted for most of my life in Italy.", "I also designed flying machines.", "I wrote my notes in mirror writing.", "I painted the Mona Lisa."], "category": "Artist"}'::jsonb, '{"answer": "Leonardo da Vinci", "accept": ["Leonardo", "Da Vinci"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000009', 4, 'question', '{"clues": ["I was born in Poland.", "I moved to Paris to study.", "I discovered two chemical elements.", "I was the first person to win Nobel Prizes in two sciences."], "category": "Scientist"}'::jsonb, '{"answer": "Marie Curie", "accept": ["Curie"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000009', 5, 'question', '{"clues": ["I was born in Stratford-upon-Avon.", "I wrote 39 plays.", "I invented hundreds of English words.", "I wrote Romeo and Juliet."], "category": "Writer"}'::jsonb, '{"answer": "William Shakespeare", "accept": ["Shakespeare"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000009', 6, 'question', '{"clues": ["I was born in Mumbai in 1973.", "I started playing international cricket at 16.", "I am called the ''Little Master''.", "I scored 100 international centuries."], "category": "Sport"}'::jsonb, '{"answer": "Sachin Tendulkar", "accept": ["Sachin", "Tendulkar"]}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000010', 'who-am-i', null, 'Things & Places', 'Guess the object or place from its clues.', 'General', 'easy', '🗺️')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000010';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000010', 1, 'question', '{"clues": ["I have hands but cannot clap.", "I have a face but no eyes.", "I hang on walls or sit on desks.", "I tell you the time."], "category": "Object"}'::jsonb, '{"answer": "A clock", "accept": ["clock", "watch"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000010', 2, 'question', '{"clues": ["I am more than 300 metres tall.", "I was built for a world fair in 1889.", "I am made of iron.", "I stand in Paris."], "category": "Landmark"}'::jsonb, '{"answer": "The Eiffel Tower", "accept": ["Eiffel Tower", "Eiffel"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000010', 3, 'question', '{"clues": ["I am made of white marble.", "I was built by an emperor.", "I am a symbol of love.", "I stand in Agra."], "category": "Landmark"}'::jsonb, '{"answer": "The Taj Mahal", "accept": ["Taj Mahal", "Taj"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000010', 4, 'question', '{"clues": ["I am full of words.", "I am arranged from A to Z.", "Teachers love me.", "I tell you what words mean."], "category": "Object"}'::jsonb, '{"answer": "A dictionary", "accept": ["dictionary"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000010', 5, 'question', '{"clues": ["I am the largest desert of hot sand.", "I stretch across North Africa.", "My name means ''desert'' in Arabic.", "Camels cross me."], "category": "Place"}'::jsonb, '{"answer": "The Sahara", "accept": ["Sahara", "Sahara Desert"]}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000011', 'guess-the-emoji', null, 'Movies & Shows', 'Decode famous films from emoji.', 'Entertainment', 'easy', '🎬')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000011';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000011', 1, 'question', '{"emojis": "🦁👑", "category": "Movie"}'::jsonb, '{"answer": "The Lion King", "accept": ["Lion King"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 2, 'question', '{"emojis": "🧊❄️👸", "category": "Movie"}'::jsonb, '{"answer": "Frozen"}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 3, 'question', '{"emojis": "🕷️🧑", "category": "Movie"}'::jsonb, '{"answer": "Spider-Man", "accept": ["Spiderman", "Spider Man"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 4, 'question', '{"emojis": "🚢🧊💔", "category": "Movie"}'::jsonb, '{"answer": "Titanic"}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 5, 'question', '{"emojis": "🦖🏝️", "category": "Movie"}'::jsonb, '{"answer": "Jurassic Park", "accept": ["Jurassic World"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 6, 'question', '{"emojis": "🧙‍♂️💍🌋", "category": "Movie"}'::jsonb, '{"answer": "The Lord of the Rings", "accept": ["Lord of the Rings", "LOTR"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 7, 'question', '{"emojis": "🐠🔍", "category": "Movie"}'::jsonb, '{"answer": "Finding Nemo", "accept": ["Finding Dory"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 8, 'question', '{"emojis": "👻🚫", "category": "Movie"}'::jsonb, '{"answer": "Ghostbusters", "accept": ["Ghost Busters"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 9, 'question', '{"emojis": "🍫🏭", "category": "Movie"}'::jsonb, '{"answer": "Charlie and the Chocolate Factory", "accept": ["Willy Wonka", "Wonka", "Chocolate Factory"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000011', 10, 'question', '{"emojis": "⭐⚔️", "category": "Movie"}'::jsonb, '{"answer": "Star Wars"}'::jsonb, null);

insert into public.game_packs (id, mode_id, owner_id, title, description, category, difficulty, cover_emoji)
values ('00000000-0000-4000-8000-000000000012', 'guess-the-emoji', null, 'Idioms & Phrases', 'English idioms hidden in emoji — perfect for language learners.', 'Language', 'medium', '💬')
on conflict (id) do update set title = excluded.title, description = excluded.description,
  category = excluded.category, difficulty = excluded.difficulty, cover_emoji = excluded.cover_emoji;
delete from public.questions where pack_id = '00000000-0000-4000-8000-000000000012';
insert into public.questions (pack_id, position, kind, content, answer, explanation) values
  ('00000000-0000-4000-8000-000000000012', 1, 'question', '{"emojis": "🌧️🐱🐶", "category": "Idiom", "hint": "Very heavy rain"}'::jsonb, '{"answer": "Raining cats and dogs", "accept": ["It''s raining cats and dogs"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 2, 'question', '{"emojis": "🍰🚶", "category": "Idiom", "hint": "Very easy"}'::jsonb, '{"answer": "A piece of cake", "accept": ["Piece of cake"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 3, 'question', '{"emojis": "🧊🔨", "category": "Idiom", "hint": "Start a conversation"}'::jsonb, '{"answer": "Break the ice", "accept": ["Breaking the ice"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 4, 'question', '{"emojis": "🐘🏠", "category": "Idiom", "hint": "An obvious problem nobody mentions"}'::jsonb, '{"answer": "Elephant in the room", "accept": ["The elephant in the room"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 5, 'question', '{"emojis": "⏰💰", "category": "Phrase"}'::jsonb, '{"answer": "Time is money"}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 6, 'question', '{"emojis": "🐦🐦🪨", "category": "Idiom", "hint": "Solve two problems at once"}'::jsonb, '{"answer": "Kill two birds with one stone", "accept": ["Two birds one stone"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 7, 'question', '{"emojis": "🍎👁️", "category": "Idiom", "hint": "Someone very precious"}'::jsonb, '{"answer": "Apple of my eye", "accept": ["The apple of my eye"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 8, 'question', '{"emojis": "🌙🔵", "category": "Idiom", "hint": "Very rarely"}'::jsonb, '{"answer": "Once in a blue moon", "accept": ["Blue moon"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 9, 'question', '{"emojis": "🐱👜", "category": "Idiom", "hint": "Reveal a secret"}'::jsonb, '{"answer": "Let the cat out of the bag", "accept": ["Cat out of the bag"]}'::jsonb, null),
  ('00000000-0000-4000-8000-000000000012', 10, 'question', '{"emojis": "💔❤️", "category": "Phrase"}'::jsonb, '{"answer": "Heartbreak", "accept": ["Broken heart", "Heartbroken"]}'::jsonb, null);
