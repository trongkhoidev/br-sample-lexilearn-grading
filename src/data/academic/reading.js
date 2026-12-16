function block(type, start, rows, instruction, options = [], limits = {}) {
  return {
    id: `reading-${start}`, block_type: type, question_start: start, question_end: start + rows.length - 1,
    instruction, config: { options, ...limits },
    ...Object.fromEntries(['question_texts', 'answers', 'evidence'].map((key, index) => [
      key, Object.fromEntries(rows.map((row, i) => [start + i, row[index]]))
    ]))
  };
}

const facts = 'Do the statements agree with the information in the passage?';
const views = 'Do the statements agree with the views of the writer?';
const oneWord = 'Write ONE WORD ONLY from the passage for each answer.';

export const reading = {
  id: 'academic-reading-demo', skill: 'reading', title: 'Reading · Academic Demo', seconds: 3600,
  parts: [
    {
      title: 'A library for everyday objects',
      paragraphs: [
        'A. In 2018 the town of Vale opened a small lending library for household equipment. Its founders noticed that many people kept drills in cupboards for months between uses. The first collection came entirely from donations. A nearby school supplied a room at no charge during the first year.',
        'B. The early volunteers had expected electrical tools to be most popular. In fact, folding tables were first on the waiting list. The library initially offered each object for a week, but reduced that period to four days for items with a waiting list.',
        'C. Before anything can be borrowed, a volunteer photographs it and checks for damage. A paper label goes on the case so that people can identify which accessories belong inside. Users pay a refundable deposit for power tools, while simple hand tools require no deposit.',
        'D. After one winter, the organisers found that some objects were being returned wet. They installed a drying rack by the entrance and changed the return routine. According to their annual report, the rack cut the number of repairs rather than the time spent on individual repairs.'
      ],
      blocks: [
        block('true_false_ng', 1, [
          ['The initial collection was bought from local shops.', 'FALSE', 0],
          ['The school provided a room for free in the first year.', 'TRUE', 0],
          ['The school planned to run its own equipment library.', 'NOT GIVEN', 'The passage describes the room the school supplied but gives no plans for a separate library.'],
          ['Folding tables were more in demand than the volunteers expected.', 'TRUE', 1],
          ['All items became subject to the four-day limit.', 'FALSE', 1],
          ['Wet returns were more common on Mondays.', 'NOT GIVEN', 'The passage describes wet returns without reporting a pattern by day.']
        ], facts),
        block('matching_information', 7, [
          ['Where is a means of identifying accessories described?', 'C', 2],
          ['Where does the text distinguish two categories of deposits?', 'C', 2],
          ['Where is a change to the return procedure described?', 'D', 3]
        ], 'Match each description to paragraphs A–D. Letters may be used more than once.', ['A', 'B', 'C', 'D']),
        block('sentence_completion', 10, [
          ['The founders noticed that ______ could remain unused for months.', 'drills', 0],
          ['A volunteer checks each item for ______.', 'damage', 2],
          ['Accessories can be identified using a ______.', 'label', 2],
          ['The drying rack reduced the number of ______.', 'repairs', 3]
        ], oneWord, [], { max_words: 1, max_numbers: 0 })
      ]
    },
    {
      title: 'Cooling a city after sunset',
      paragraphs: [
        'A. During a heatwave, a city can remain warmer than its surroundings well after sunset. Brick and concrete absorb solar energy and release it slowly. Researchers in Port Isla placed identical sensors at street level to determine whether the timing of peak heat differed between districts.',
        'B. The sensors recorded their highest readings at four in the afternoon in the park. On the narrow shopping street, the peak occurred two hours later. Although the street was shaded at midday, neighbouring walls continued releasing stored heat until late in the evening.',
        'C. One proposal would cover roofs in a light coating that reflects sunlight. On a warehouse roof, a trial lowered the surface temperature by twelve degrees. The researchers emphasised that the measuring instrument was on the roof itself and that the trial could not establish a change in indoor temperature.',
        'D. A second proposal introduces trees to provide shade and release moisture. Because the first trials planted identical trees, a disease spread rapidly. The city now mixes several species and collects rainwater in underground tanks for use during dry periods.',
        'E. I would prioritise measuring conditions where people spend their evenings. A city-wide mean is convenient, but it misses differences between streets. In my view the intervention should be chosen street by street. A uniform programme might be easier to administer and could still leave residents of the hottest streets with little relief.'
      ],
      blocks: [
        block('matching_headings', 14, [
          ['Paragraph B', 'iii', 1], ['Paragraph C', 'i', 2],
          ['Paragraph D', 'iv', 3], ['Paragraph E', 'ii', 4]
        ], 'Choose the correct heading for each paragraph.', [
          'i. What a roof trial can establish', 'ii. Choosing interventions at street level',
          'iii. Heat peaks at different times', 'iv. Diversifying trees and their water supply', 'v. Closing streets in the afternoon'
        ]),
        block('yes_no_ng', 18, [
          ['Evening measurements should reflect where people spend their time.', 'YES', 4],
          ['The writer favours a single intervention across the city.', 'NO', 4],
          ['The writer expects the proposed coatings to last ten years.', 'NOT GIVEN', 'The writer makes no prediction about how long the coating would last.'],
          ['A city-wide average can hide differences between streets.', 'YES', 4]
        ], views),
        block('multiple_choice', 22, [
          ['Where was the instrument in the warehouse trial?', 'B', 2],
          ['What is collected in underground tanks?', 'C', 3]
        ], 'Choose the correct letter.', ['A. Inside the warehouse', 'B. On a roof', 'C. Rainwater', 'D. Seawater']),
        block('short_answer', 24, [
          ['What did the researchers place at street level?', 'sensors', 0],
          ['What spread among identical trees?', 'disease', 3],
          ['What material, besides concrete, releases stored solar heat?', 'brick', 0]
        ], oneWord, [], { max_words: 1, max_numbers: 0 })
      ]
    },
    {
      title: 'Cataloguing the sounds of a wetland',
      material: `<figure class="academic-diagram"><figcaption>Layout of the floating recorder</figcaption>
        <ol><li>[31] · Top of the frame</li><li>[32] · Upper rail</li><li>[33] · Sealed box</li></ol>
        <p>Water surface</p></figure>`,
      paragraphs: [
        'A. For a survey of Mere Fen, water engineer Claire Imani designed a platform that would float above the reeds. A sealed battery box sat at the bottom of a frame. A microphone was clipped to the upper rail. A small shield between the microphone and the sky reduced interference from rain.',
        'B. Sound analyst Arun Bell recorded brief samples at regular intervals. He found that insect calls were strongest after sunset, whereas the distinctive clicks of marsh birds occurred most often before sunrise. Wind was a persistent source of noise in both periods.',
        'C. Volunteer coordinator Mila Ruiz recruited people to label samples. For the first week everyone labelled the same material. Ruiz used the differences between their labels as the basis for training. From the second week, two volunteers independently marked each new clip.',
        'D. Bell later compared automated labels with the volunteer labels. The system did well on bird calls when the wind was light. During storms, it confused two species. He retained the storm recordings as a separate set for evaluating future improvements.',
        'E. The project released the clips with a licence permitting educational use. Schools asked for background material on the plants, so Imani added a guide to the reeds. A separate map shows the position of each recorder but deliberately leaves out the sites of rare nests.'
      ],
      blocks: [
        block('matching_features', 27, [
          ['Designed a floating platform.', 'A', 0],
          ['Kept storm recordings to assess later improvements.', 'B', 3],
          ['Used label disagreements in training.', 'C', 2],
          ['Added a guide for schools.', 'A', 4]
        ], 'Match each action to the correct person. Letters may be used more than once.', [
          'A. Claire Imani', 'B. Arun Bell', 'C. Mila Ruiz'
        ]),
        block('diagram_completion', 31, [
          ['Top position [31]: rain protection', 'shield', 0],
          ['Upper rail [32]: recording device', 'microphone', 0],
          ['Bottom of frame [33]: sealed box containing the power source', 'battery', 0]
        ], oneWord, [], { max_words: 1, max_numbers: 0 }),
        block('true_false_ng', 34, [
          ['Insect calls were strongest after sunset.', 'TRUE', 1],
          ['Each new clip was labelled by one volunteer in week two.', 'FALSE', 2],
          ['More volunteers joined in the second week than in the first.', 'NOT GIVEN', 'The passage explains the labelling procedure but gives no volunteer headcounts by week.'],
          ['The map identifies the sites of rare nests.', 'FALSE', 4]
        ], facts),
        block('fill_blank', 38, [
          ['The two species were confused during ______.', 'storms', 3],
          ['The published clips may be used for ______ purposes.', 'educational', 4],
          ['A map identifies the position of each ______.', 'recorder', 4]
        ], oneWord, [], { max_words: 1, max_numbers: 0 })
      ]
    }
  ]
};

for (const part of reading.parts) {
  for (const item of part.blocks) item.config.question_texts = item.question_texts;
}
