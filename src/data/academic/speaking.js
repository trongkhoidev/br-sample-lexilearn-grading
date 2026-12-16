export const speaking = {
  id: 'academic-speaking-demo', skill: 'speaking', title: 'Speaking · Academic Demo', seconds: 780,
  parts: [
    {
      part: 1, title: 'Introduction and interview', turns: [
        { text: 'Where do you live, and what do you like about that area?', seconds: 55 },
        { text: 'How often do you visit public places such as libraries or parks?', seconds: 55 },
        { text: 'What do you usually do when you go to one of these places?', seconds: 55 },
        { text: 'Has the way you spend time in your neighbourhood changed since you were younger?', seconds: 55 }
      ]
    },
    {
      part: 2, title: 'Long turn', turns: [
        {
          text: 'Describe a public place in your area that you enjoy visiting.',
          points: ['where it is', 'what you can do there', 'who you usually go there with', 'and explain why you enjoy visiting it'],
          prepare: 60, seconds: 120
        },
        { text: 'Would you recommend this place to someone visiting your area?', seconds: 30 }
      ]
    },
    {
      part: 3, title: 'Discussion', turns: [
        { text: 'Why do some public places attract a wider range of people than others?', seconds: 65 },
        { text: 'How should a city decide which public places to invest in?', seconds: 65 },
        {
          text: 'How could cities make the kinds of public places we discussed more accessible?', seconds: 65,
          followUps: [
            { cue: /\b(?:park|gardens?|outdoors?)\b/i, text: 'What could cities do to make public green spaces more accessible throughout the year?' },
            { cue: /\b(?:librar(?:y|ies)|museum)\b/i, text: 'What can libraries or museums do to attract people who rarely visit them?' }
          ]
        },
        { text: 'How might public places in cities change over the next twenty years?', seconds: 65 }
      ]
    }
  ]
};

export function speakingTurns(exam, selection) {
  return exam.parts.filter(part => !selection || String(part.part) === selection)
    .flatMap(part => part.turns.map(turn => ({ ...turn, part: part.part, title: part.title })));
}
