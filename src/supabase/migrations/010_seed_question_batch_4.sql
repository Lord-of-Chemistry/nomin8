INSERT INTO public.question_bank (
  question_text, question_order, category, is_active
)
VALUES
  -- PERSONALITY (147–151)
  ('Act like they have everything under control when they do not?', 147, 'personality', TRUE),
  ('Have a completely different personality around close friends?', 148, 'personality', TRUE),
  ('Turn a simple choice into a philosophical discussion?', 149, 'personality', TRUE),
  ('Be the most dramatic storyteller in the group?', 150, 'personality', TRUE),
  ('Stay unusually calm when plans change?', 151, 'personality', TRUE),

  -- FRIENDSHIP (152–156)
  ('Remember exactly how every friendship in the group began?', 152, 'friendship', TRUE),
  ('Travel with a friend using only a vague plan?', 153, 'friendship', TRUE),
  ('Keep everyone connected after graduation?', 154, 'friendship', TRUE),
  ('Know when a friend needs advice and when they need silence?', 155, 'friendship', TRUE),
  ('Turn an ordinary hangout into a cherished memory?', 156, 'friendship', TRUE),

  -- CHAOS (157–161)
  ('Accidentally become responsible for an event they did not organise?', 157, 'chaos', TRUE),
  ('Make a random suggestion that everyone actually agrees to?', 158, 'chaos', TRUE),
  ('Start a countdown for something completely unimportant?', 159, 'chaos', TRUE),
  ('Turn a peaceful group discussion into a hilarious argument?', 160, 'chaos', TRUE),
  ('Have the most unexpected search history?', 161, 'chaos', TRUE),

  -- INTELLIGENCE (162–166)
  ('Notice a pattern before anyone else does?', 162, 'intelligence', TRUE),
  ('Find a clever answer to an impossible-looking question?', 163, 'intelligence', TRUE),
  ('Remember directions after visiting somewhere once?', 164, 'intelligence', TRUE),
  ('Challenge an assumption everyone else accepts?', 165, 'intelligence', TRUE),
  ('Explain why a seemingly obvious solution will not work?', 166, 'intelligence', TRUE),

  -- SOCIAL LIFE (167–171)
  ('Make a new friend during a very short journey?', 167, 'social_life', TRUE),
  ('Get recognised by people from completely different places?', 168, 'social_life', TRUE),
  ('Know how to rescue an awkward conversation?', 169, 'social_life', TRUE),
  ('Be invited to two events happening at the same time?', 170, 'social_life', TRUE),
  ('Remember everyone''s birthday without checking social media?', 171, 'social_life', TRUE),

  -- LIFESTYLE (172–176)
  ('Have a collection of things nobody else understands?', 172, 'lifestyle', TRUE),
  ('Spend hours perfecting a playlist?', 173, 'lifestyle', TRUE),
  ('Be ready for a trip long before everyone else?', 174, 'lifestyle', TRUE),
  ('Keep a journal consistently for years?', 175, 'lifestyle', TRUE),
  ('Find a new favourite food and eat it repeatedly?', 176, 'lifestyle', TRUE),

  -- EMBARRASSING (177–181)
  ('Accidentally reply to a message in the wrong group chat?', 177, 'embarrassing', TRUE),
  ('Mistake a stranger for someone they know?', 178, 'embarrassing', TRUE),
  ('Forget why they opened an app in the first place?', 179, 'embarrassing', TRUE),
  ('Say "you too" when it makes absolutely no sense?', 180, 'embarrassing', TRUE),
  ('Realise their camera was on during an awkward moment?', 181, 'embarrassing', TRUE),

  -- FUTURE (182–186)
  ('Become known for changing their community for the better?', 182, 'future', TRUE),
  ('Work on a project that gets international recognition?', 183, 'future', TRUE),
  ('Become a mentor to younger people someday?', 184, 'future', TRUE),
  ('Build a home where everyone loves to gather?', 185, 'future', TRUE),
  ('Achieve something nobody in their family expected?', 186, 'future', TRUE),

  -- WHOLESOME (187–191)
  ('Offer help before anyone has to ask?', 187, 'wholesome', TRUE),
  ('Remember to celebrate other people''s little victories?', 188, 'wholesome', TRUE),
  ('Make everyone feel heard during a disagreement?', 189, 'wholesome', TRUE),
  ('Keep a friendship strong through difficult seasons?', 190, 'wholesome', TRUE),
  ('Make ordinary days feel special for the people around them?', 191, 'wholesome', TRUE),

  -- ROMANCE (192–196)
  ('Get excited over a thoughtful handwritten note?', 192, 'romance', TRUE),
  ('Prefer a long conversation over an expensive gift?', 193, 'romance', TRUE),
  ('Remember the little things someone they like mentions?', 194, 'romance', TRUE),
  ('Believe consistency matters more than grand gestures?', 195, 'romance', TRUE),
  ('Fall for someone who makes them laugh effortlessly?', 196, 'romance', TRUE);