const data = {
  years: [2010, 2015, 2020, 2025],
  travel: [
    { mode: 'Car', values: [58, 54, 47, 39] },
    { mode: 'Public transport', values: [28, 30, 33, 35] },
    { mode: 'Bicycle', values: [14, 16, 20, 26] }
  ]
};

const task1 = 'The table shows the percentage of commuters in the city of Eastport who used three different modes of transport to travel to work between 2010 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.';
const task2 = 'Some people think cities should make public transport free for everyone. Others argue that passengers should continue to pay fares so that services can improve. Discuss both views and give your own opinion. Give reasons for your answer and include any relevant examples from your own knowledge or experience.';

const table = `<table class="academic-data-table">
  <caption>Main mode of travel to work in Eastport (%)</caption>
  <thead><tr><th scope="col">Mode</th>${data.years.map(year => `<th scope="col">${year}</th>`).join('')}</tr></thead>
  <tbody>${data.travel.map(row => `<tr><th scope="row">${row.mode}</th>${row.values.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody>
</table>`;

export const writingDrills = {
  overview: { task: 1, label: 'Overview', instruction: 'Viết một đoạn overview. Nêu xu hướng chính và sự thay đổi về khoảng cách giữa các phương thức.' },
  thesis: { task: 2, label: 'Thesis', instruction: 'Viết thesis nêu rõ quan điểm của bạn sau khi giới thiệu hai phía của vấn đề.' },
  body: { task: 2, label: 'Body paragraph', instruction: 'Viết một đoạn thân bài. Phát triển một lập luận bằng lý do, ví dụ và liên hệ với đề.' }
};

export const writing = {
  id: 'academic-writing-demo', skill: 'writing', title: 'Writing · Academic Demo', seconds: 3600,
  parts: [task1, task2].map((prompt, index) => {
    const task = index + 1;
    const minimum = task === 1 ? 150 : 250;
    return {
      task, title: `Writing Task ${task}`, prompt, minimum, chart: task === 1 ? data : undefined,
      paragraphs: [prompt], material: task === 1 ? table : '',
      blocks: [{
        id: `writing-${task}`, block_type: `writing_task${task}`,
        question_start: task, question_end: task,
        instruction: `Write at least ${minimum} words. Suggested time: ${task === 1 ? 20 : 40} minutes.`
      }]
    };
  })
};
