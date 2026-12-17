
BEGIN;

WITH new_questions(batch_order, category, question_text) AS (
  VALUES
  -- PERSONALITY
  (1, 'personality', 'Turn a five-minute story into a full documentary?'),
  (2, 'personality', 'Pretend to understand something and get exposed?'),
  (3, 'personality', 'Have a comeback three business days too late?'),
  (4, 'personality', 'Overthink a simple text message?'),
  (5, 'personality', 'Give themselves a motivational speech in the mirror?'),
  (6, 'personality', 'Be convinced they are always right?'),
  (7, 'personality', 'Have the most unpredictable mood swings?'),
  (8, 'personality', 'Turn a minor inconvenience into a life crisis?'),
  (9, 'personality', 'Remember a random detail from five years ago?'),
  (10, 'personality', 'Talk to themselves and accidentally answer back?'),

  -- FRIENDSHIP
  (11, 'friendship', 'Remember everyone''s birthday without reminders?'),
  (12, 'friendship', 'Become the unofficial therapist of the group?'),
  (13, 'friendship', 'Defend a friend even when they are clearly wrong?'),
  (14, 'friendship', 'Organise a reunion years after everyone loses touch?'),
  (15, 'friendship', 'Know everyone''s secrets but reveal none?'),
  (16, 'friendship', 'Make friends with the entire group of strangers?'),
  (17, 'friendship', 'Be the first to notice when a friend is upset?'),
  (18, 'friendship', 'Start a group chat and immediately abandon it?'),
  (19, 'friendship', 'Keep a friendship alive through random memes?'),
  (20, 'friendship', 'Give the most thoughtful surprise gift?'),

  -- CHAOS
  (21, 'chaos', 'Accidentally start a rumour about themselves?'),
  (22, 'chaos', 'Become famous for an extremely ridiculous reason?'),
  (23, 'chaos', 'Get into an argument with a fictional character?'),
  (24, 'chaos', 'Turn a normal outing into an unforgettable adventure?'),
  (25, 'chaos', 'Press a button without knowing what it does?'),
  (26, 'chaos', 'Accidentally become the leader of a completely random group?'),
  (27, 'chaos', 'Laugh during a moment when everyone else is serious?'),
  (28, 'chaos', 'Get lost inside a building they have visited before?'),
  (29, 'chaos', 'Make a situation ten times more complicated?'),
  (30, 'chaos', 'Survive an entire day without knowing what is happening?'),

  -- INTELLIGENCE
  (31, 'intelligence', 'Solve a mystery nobody else noticed?'),
  (32, 'intelligence', 'Win an argument using a completely unexpected fact?'),
  (33, 'intelligence', 'Figure out a plot twist before everyone else?'),
  (34, 'intelligence', 'Find a solution when everyone has given up?'),
  (35, 'intelligence', 'Remember information after reading it just once?'),
  (36, 'intelligence', 'Ask a question that makes everyone rethink everything?'),
  (37, 'intelligence', 'Invent something genuinely useful?'),
  (38, 'intelligence', 'Spot a lie from a tiny detail?'),
  (39, 'intelligence', 'Become the group''s unofficial tech support?'),
  (40, 'intelligence', 'Win a quiz competition without studying?'),

  -- SOCIAL LIFE
  (41, 'social_life', 'Become popular without even trying?'),
  (42, 'social_life', 'Start a conversation with literally anyone?'),
  (43, 'social_life', 'Forget someone''s name immediately after meeting them?'),
  (44, 'social_life', 'Become friends with a celebrity if they met one?'),
  (45, 'social_life', 'Be recognised everywhere they go?'),
  (46, 'social_life', 'Accidentally send a message to the wrong group chat?'),
  (47, 'social_life', 'Make a stranger laugh within two minutes?'),
  (48, 'social_life', 'Disappear from social media for months without explanation?'),
  (49, 'social_life', 'Have the most interesting conversations at a party?'),
  (50, 'social_life', 'Become the centre of attention without intending to?'),

  -- LIFESTYLE
  (51, 'lifestyle', 'Spend an entire weekend watching one series?'),
  (52, 'lifestyle', 'Have a perfectly organised room?'),
  (53, 'lifestyle', 'Buy something and immediately regret it?'),
  (54, 'lifestyle', 'Wake up early even without an alarm?'),
  (55, 'lifestyle', 'Spend an hour deciding what to eat?'),
  (56, 'lifestyle', 'Have an oddly specific daily routine?'),
  (57, 'lifestyle', 'Become a professional chef if they tried?'),
  (58, 'lifestyle', 'Pack for a trip as if they are relocating permanently?'),
  (59, 'lifestyle', 'Forget where they put something they are holding?'),
  (60, 'lifestyle', 'Turn their home into a beautifully decorated space?'),

  -- EMBARRASSING
  (61, 'embarrassing', 'Wave back at someone who was waving at another person?'),
  (62, 'embarrassing', 'Trip over absolutely nothing in public?'),
  (63, 'embarrassing', 'Laugh so hard they cannot explain the joke?'),
  (64, 'embarrassing', 'Call a teacher or stranger by the wrong name?'),
  (65, 'embarrassing', 'Walk into a room and forget why they came?'),
  (66, 'embarrassing', 'Send a screenshot to the person being screenshotted?'),
  (67, 'embarrassing', 'Sing confidently while getting every lyric wrong?'),
  (68, 'embarrassing', 'Tell a joke and be the only person laughing?'),
  (69, 'embarrassing', 'Accidentally like a very old social media post?'),
  (70, 'embarrassing', 'Have an entire conversation with someone who mistook them for another person?'),

  -- FUTURE
  (71, 'future', 'Become a successful entrepreneur?'),
  (72, 'future', 'Write a bestselling book?'),
  (73, 'future', 'Become famous for their professional achievements?'),
  (74, 'future', 'Move to another country and start a new life?'),
  (75, 'future', 'Become the wealthiest person in their friend group?'),
  (76, 'future', 'Invent something that changes everyday life?'),
  (77, 'future', 'Become a respected leader in their community?'),
  (78, 'future', 'Have the most unexpected career?'),
  (79, 'future', 'Become a household name?'),
  (80, 'future', 'Retire early and spend their days travelling?'),

  -- WHOLESOME
  (81, 'wholesome', 'Adopt every stray animal they encounter?'),
  (82, 'wholesome', 'Remember to check on everyone in the group?'),
  (83, 'wholesome', 'Give someone a compliment that makes their entire week?'),
  (84, 'wholesome', 'Make a birthday feel special for everyone?'),
  (85, 'wholesome', 'Help someone without expecting anything in return?'),
  (86, 'wholesome', 'Keep every handwritten note they receive?'),
  (87, 'wholesome', 'Cry during a genuinely heartwarming movie?'),
  (88, 'wholesome', 'Make everyone feel included?'),
  (89, 'wholesome', 'Remember the little things people tell them?'),
  (90, 'wholesome', 'Give the best hugs to their friends?'),

  -- ROMANCE
  (91, 'romance', 'Develop a crush and deny it for months?'),
  (92, 'romance', 'Fall for someone because of their sense of humour?'),
  (93, 'romance', 'Replay a conversation with their crush all night?'),
  (94, 'romance', 'Make the first move?'),
  (95, 'romance', 'Write a heartfelt love letter?'),
  (96, 'romance', 'Get nervous when their crush walks into the room?'),
  (97, 'romance', 'Remember every tiny detail about someone they like?'),
  (98, 'romance', 'Accidentally reveal their crush to the entire group?'),
  (99, 'romance', 'Believe in love at first sight?'),
  (100, 'romance', 'Have the most elaborate romantic daydreams?')
)

INSERT INTO public.question_bank (
  question_text,
  question_order,
  category,
  is_active
)
SELECT
  nq.question_text,
  COALESCE(
    (SELECT MAX(question_order) FROM public.question_bank), 0
  ) + nq.batch_order,
  nq.category,
  TRUE
FROM new_questions nq
ORDER BY nq.batch_order
ON CONFLICT DO NOTHING;

COMMIT;
