const sections = [
  {
    title: 'Booking a repair workshop',
    intro: 'Part one. You will hear a caller and a receptionist discussing a community workshop.',
    groups: [
      ['form_completion', 'Write ONE WORD AND/OR ONE NUMBER for each answer.', { max_words: 1, max_numbers: 1 }, [
        ['Surname: ______', 'Mercer', 'My surname is Mercer. That is M E R C E R. The booking should be in my name, because my neighbour may have to work on the day. Could you send me a confirmation once you have entered the details?'],
        ['Preferred day: ______', 'Saturday', 'We have space on Friday evening and on Saturday morning. Sunday is reserved for our volunteers. I work late on Fridays, so Saturday would be the only day I could manage. Morning would suit me.'],
        ['Fee: £______', '18', 'The full price used to be twenty pounds. We have just received a small grant and can now charge eighteen. That includes the materials you will use in the workshop. You can pay when you arrive.'],
        ['Bring a broken ______.', 'lamp', 'People sometimes bring a toaster, but we are starting with things that are easier to inspect. If you have a broken lamp, bring that. We will show you how to look for a fault before you try to fix it.'],
        ['Street: ______ Road', 'Maple', 'The venue is on Maple Road. There is a larger branch on Oak Street, but the repair workshop uses the room at the back of our smaller branch. The door is painted blue.']
      ]],
      ['note_completion', 'Write ONE WORD AND/OR ONE NUMBER for each answer.', { max_words: 1, max_numbers: 1 }, [
        ['Meet in room ______.', '4', 'Once you come through the blue door, go straight past reception. The room number on your old leaflet is two. Please ignore that. We have moved to room four to give everyone a little more space.'],
        ['Wear ______ shoes.', 'closed', 'Please wear closed shoes. The workshop floor is usually clear, but small pieces of metal can fall while people are working. There will be gloves available on the day if you need any.'],
        ['Maximum number of participants: ______.', '12', 'Nobody has to share a table if we keep the group small. We can take a maximum of twelve participants. If the morning is full by tomorrow, I can put extra names on a separate waiting list.'],
        ['A ______ will be provided for each participant.', 'notebook', 'People asked for somewhere to record the steps they had followed. We provide a notebook for each participant now. You can also take a photo of your work if the person next to you agrees.'],
        ['Request a refund at least ______ hours before the start.', '48', 'Call us if you need to cancel. A lot of people call a day in advance, but we need forty-eight hours before the start to offer a refund. After that we can only transfer your place if someone is waiting.']
      ]]
    ]
  },
  {
    title: 'A tour of the riverside centre',
    intro: 'Part two. You will hear a guide welcome visitors to the riverside centre. Look at the map.',
    material: `<figure class="academic-map"><figcaption>Riverside Centre · north at the top</figcaption>
      <div aria-label="Three-by-three map with the main entrance in the bottom centre">
      <span>A</span><span>B</span><span>C</span><span>D</span><span>Courtyard</span><span>E</span><span>F</span><span>Entrance</span><span>G</span>
      </div></figure>`,
    groups: [
      ['map_labeling', 'Choose the correct letter, A–G, on the map.', { options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }, [
        ['Reception', 'F', 'You have come in through the main entrance at the south of the plan. The room immediately to your left is reception. The staff there can give you a printed map if your group needs one.'],
        ['Cafe', 'G', 'The cafe is just across the entrance hall from reception, to your right as you arrive. It has a separate door onto the road, so you can return later even if the centre has closed.'],
        ['Exhibition', 'D', 'Head north from the entrance until you reach the central courtyard. On its west side you will find the exhibition. Give yourself at least ten minutes in there if you want to see the photographs.'],
        ['Boat store', 'E', 'The other building facing the courtyard is on the east side. That is where our boats are stored. Visitors can look through the window, but please leave the door clear for members.'],
        ['Education room', 'B', 'If you walk due north from the courtyard, the room directly in front of you is the education room. Groups meet there before they go down to the water. There are seats for the whole group.'],
        ['Viewing terrace', 'C', 'Look at the top right corner of the map. The area there is the viewing terrace. On a clear day you can see where a small stream joins the main river. There is a low wall all the way round.']
      ]],
      ['multiple_choice', 'Choose the correct letter.', { options: ['A. At reception', 'B. At the cafe', 'C. Online', 'D. By the river'] }, [
        ['Where should visitors collect binoculars?', 'A', 'You can borrow binoculars at reception. Please tell the receptionist if you will be out for longer than an hour. We keep a few smaller pairs for children. They are all stored in the same cupboard.'],
        ['Where are advance tickets available?', 'C', 'You can buy advance tickets online. They are particularly helpful if you are coming at the weekend. On quieter days you can turn up without a reservation and join the next group, subject to availability.'],
        ['Where should visitors leave used cups?', 'B', 'Bring any used cups back to the cafe. Our cups are washed and used again. The bins near the courtyard are for general waste, so please do not put cups there, even when they look disposable.'],
        ['Where does the wildlife walk begin?', 'D', 'For the wildlife walk, meet your guide down by the river. We used to start indoors, but that made it harder to find the right group during the busy season. Look for the green sign near the path.']
      ]]
    ]
  },
  {
    title: 'Planning a student field project',
    intro: 'Part three. Two students discuss a small field project, then share their plan with their tutor.',
    groups: [
      ['matching', 'Match each task to the person who will do it. Letters may be used more than once.', { options: ['A. Jo', 'B. Sam', 'C. The tutor'] }, [
        ['Book the meeting room', 'A', 'Sam, I pass the booking office every morning, so let me book the room. That is Jo on your list. We should be able to use the same room for both of our meetings if we ask early enough.'],
        ['Prepare the field map', 'B', 'Jo, you are already doing the booking, so I will make the map. I have the map from last year and can update the paths before we go. Please put that next to my name, Sam.'],
        ['Check the consent form', 'C', 'I am happy to review your consent form, says the tutor. You should write it yourselves and send it to me before you contact the volunteers. I will let you know whether it needs any changes.'],
        ['Bring spare batteries', 'B', 'I can bring spare batteries, says Sam. I already have some at home, and they fit the recorder we are borrowing. I will test them before leaving so we know which ones are charged.'],
        ['Call the site manager', 'A', 'Jo can call the site manager while I am in class tomorrow, says Sam. That makes sense, Jo replies. I will ask whether we need to tell them in advance which paths we plan to use.']
      ]],
      ['table_completion', 'Write ONE WORD AND/OR ONE NUMBER for each answer.', { max_words: 1, max_numbers: 1 }, [
        ['Pilot | Number of volunteers: ______', '6', 'There may be twenty people in the main study, but we only need six volunteers for the pilot. That will be enough to find out whether the instructions are clear. We can ask for a wider group later.'],
        ['Pilot | Equipment to test: ______', 'recorders', 'In the pilot, pay particular attention to the recorders. Take a few short samples and check that you can listen to them after bringing the equipment back. There is no need to process them all.'],
        ['Main study | Preferred month: ______', 'October', 'We considered September. However, the site will still be busy with visitors then. October is when we should actually do the main study. Confirm the date as soon as you have permission.'],
        ['Analysis | Compare samples taken at ______ and dusk.', 'dawn', 'In your analysis, compare samples taken at dawn with samples from dusk. Midday is less useful for your research question. Make sure you can identify the time of each recording from its filename.'],
        ['Report | Include an appendix with the survey ______.', 'questions', 'When you write the report, include the survey questions in an appendix. Readers need to know exactly what you asked. Summarise the answers in the main report and keep the original notes safe.']
      ]]
    ]
  },
  {
    title: 'How seeds travel',
    intro: 'Part four. You will hear a short lecture about the dispersal of seeds.',
    groups: [
      ['note_completion', 'Write ONE WORD ONLY for each answer.', { max_words: 1, max_numbers: 0 }, [
        ['Air movement: ______ keep some seeds in the air.', 'hairs', 'Some seeds have groups of fine hairs. The hairs increase the surface exposed to moving air, which can keep the seed airborne for longer. When the wind falls, the seed descends and may settle far from the parent.'],
        ['Water movement: a layer of ______ can keep a seed dry.', 'wax', 'A seed carried by water must survive being wet on the outside for a long time. A thin layer of wax can keep the inner tissue dry. Not every seed with that layer travels by water, however.'],
        ['Animal transport: ______ attach some seeds to fur.', 'hooks', 'Other seeds travel on the outside of animals. Tiny hooks catch in the fur when an animal brushes past. The seeds may later fall off when the animal rubs against a tree or sheds its winter coat.'],
        ['Fruit attracts animals mainly by its colour and ______.', 'smell', 'Animals moving seeds inside fruit find it in several ways. Colour is important for some species, and smell is another main cue. Shape can be recognised at close range, though it is less likely to attract an animal from a distance.'],
        ['Ants carry some seeds into their ______.', 'nests', 'Ants sometimes carry seeds into their nests. They remove the small food reward from one end. The remaining seed is often left in a place where it is protected from animals that would eat it.'],
        ['Some pods release seeds when they become ______.', 'dry', 'In certain plants the sides of a pod pull in different directions as they lose water. When the pods become dry, they can spring open and throw seeds a short distance. The movement is sudden.'],
        ['Experiment: mark the starting point with a ______.', 'flag', 'To measure the distance travelled, mark the starting point with a flag. It should remain visible above the grass for the whole field session. Use a tape to measure the distance from that point to each seed you collect.'],
        ['Record direction with a ______.', 'compass', 'Distance by itself tells us little about the wind. Use a compass to record direction from the release point as well. Later, you can compare the pattern with the wind direction noted that morning.'],
        ['Use a ______ to collect seeds on a stream.', 'net', 'Collecting seeds in water is harder. Place a light net across part of the stream and check it regularly. A solid barrier would change the flow and could send seeds around the place you are trying to sample.'],
        ['Long-term research can identify newly established ______.', 'populations', 'A single survey can show where seeds travelled. If you return in later years, you may be able to identify newly established populations. That distinction matters, because many seeds reach a new place and then fail to grow there.']
      ]]
    ]
  }
];

export const listening = {
  id: 'academic-listening-demo', skill: 'listening', title: 'Listening · Academic Demo', seconds: 1800,
  audioSeconds: 1680, audio: 'academic/listening-demo.mp3', soundCheck: 'academic/volume-check.mp3',
  parts: sections.map((section, partIndex) => {
    let n = partIndex * 10 + 1;
    return {
      title: section.title, material: section.material, intro: section.intro, start: partIndex * 420,
      blocks: section.groups.map(([type, instruction, config, rows]) => {
        const start = n;
        const block = {
          id: `listening-${start}`, block_type: type, question_start: start, question_end: start + rows.length - 1,
          instruction, config: { ...config, question_texts: {} }, answers: {}, evidence: {}
        };
        for (const [question, answer, text] of rows) {
          const offset = n - (partIndex * 10 + 1);
          block.config.question_texts[n] = question;
          block.answers[n] = answer;
          block.evidence[n] = { start: partIndex * 420 + 24 + offset * 37, end: partIndex * 420 + 57 + offset * 37, text };
          n++;
        }
        return block;
      })
    };
  })
};
