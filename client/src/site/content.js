// All the text of the public website pages lives here, so it is easy to edit.

export const site = {
  name: 'Task Board',
  mark: 'TB',
  eyebrow: 'Team Task Management',
  headline: 'See who is doing what, and what is left',
  tagline:
    'Task Board gives a small team one board per project: create tasks, assign them, drag them from To Do to Done and discuss them in comments.',
  demoHint: 'Three demo accounts are on the login page, so you can see what different team members see.',
  cta: { to: '/login', label: 'Try the demo' },
  bandTitle: 'Open a board with demo projects and tasks',
  footer: 'A team task board built with React, Node.js and PostgreSQL.',

  nav: [
    { to: '/', label: 'Home' },
    { to: '/features', label: 'Features' },
    { to: '/how-to-use', label: 'How to use' },
    { to: '/about', label: 'About' },
    { to: '/contact', label: 'Contact' },
  ],

  stats: [
    { value: '3', label: 'columns per board' },
    { value: 'Drag', label: 'and drop to move tasks' },
    { value: 'Private', label: 'projects, members only' },
    { value: '3', label: 'priority levels' },
  ],

  featuresLead: 'Simple project tracking for a team that does not need a heavy tool.',

  features: [
    {
      title: 'Kanban board',
      text: 'Each project has three columns: To Do, In Progress and Done, with a count on each.',
      points: ['Drag and drop cards between columns', 'A status dropdown on each card for phones', 'Columns stack on small screens'],
    },
    {
      title: 'Projects and members',
      text: 'Create a project, add teammates by email and keep the work visible only to them.',
      points: ['The owner adds and removes members', 'Non-members cannot open the project', 'Progress bar on every project'],
    },
    {
      title: 'Tasks with detail',
      text: 'Give every task a description, a priority, an assignee and a due date.',
      points: ['Low, medium and high priority', 'Overdue dates are highlighted', 'Assign only to project members'],
    },
    {
      title: 'Comments',
      text: 'Discuss a task where the work is, instead of in a separate chat.',
      points: ['Author and time on every comment', 'Authors can delete their own comments', 'The project owner can moderate'],
    },
    {
      title: 'Filters and search',
      text: 'Find the tasks that matter right now.',
      points: ['Filter by assignee', 'Filter by priority', 'Search task titles and descriptions'],
    },
    {
      title: 'Secure by design',
      text: 'Every request is checked on the server, not only hidden in the screen.',
      points: ['JWT login with hashed passwords', 'Membership checked on every route', 'Clear errors for invalid input'],
    },
    {
      title: 'Ask the assistant',
      text: 'Ask about overdue tasks, your own work or the progress of the project in plain English. It works out of the box, with no API key.',
      points: ['"Which tasks are overdue?"', '"What should I work on?"', 'Only knows the project you are looking at', 'Can be upgraded to an AI model by the owner'],
    },
  ],

  audienceLead:
    'For small software teams, college project groups and any team that shares a list of work and wants to see progress at a glance.',

  audience: [
    { who: 'Team leads and project owners', text: 'Create projects, add your teammates and follow progress with a simple done-out-of-total bar.' },
    { who: 'Team members', text: 'See what is assigned to you, move tasks as you work and discuss them in comments.' },
    { who: 'Students and small groups', text: 'Split a college or side project into tasks so everyone knows their part and the deadline.' },
  ],

  problems: [
    { problem: 'Nobody is sure who is doing what.', answer: 'Every task has an assignee and a status that everyone can see.' },
    { problem: 'Deadlines are missed quietly.', answer: 'Overdue dates are highlighted on the task card.' },
    { problem: 'Discussion is scattered across chat apps.', answer: 'Comments stay on the task they are about.' },
    { problem: 'Work is visible to people who should not see it.', answer: 'Only members of a project can open it.' },
  ],

  gettingStarted: [
    'Click "Try the demo" at the top of this page. The login page opens.',
    'Click one of the three demo buttons. Each demo user sees different projects.',
    'Click "Log in". Your projects page opens.',
    'To make your own account instead, click "Register" on the login page.',
  ],

  guide: [
    {
      role: 'Project owner',
      intro: 'You set up the project and the team.',
      steps: [
        'On the projects page, click "+ New project". Enter a name and description, then click "Create project".',
        'Open the project and click "Settings".',
        'Type a teammate’s email and click "Add member". They must have registered first.',
        'Rename the project, remove a member or delete the project from the same Settings window.',
        'Watch the progress bar on the projects page: it shows tasks done out of the total.',
      ],
    },
    {
      role: 'Team member',
      intro: 'You create tasks and keep their status up to date.',
      steps: [
        'Open a project. The board has three columns: To Do, In Progress and Done.',
        'Click "+ New task". Enter a title, set the priority, assignee and due date, then click "Create task".',
        'Move a task by dragging its card to another column, or use the status dropdown on the card (easier on a phone).',
        'Click a task title to edit it or read its details.',
        'Use the search box and the assignee and priority filters above the board to find tasks.',
      ],
    },
    {
      role: 'Discussing a task',
      intro: 'Keep questions and decisions next to the work.',
      steps: [
        'Click the task title to open it.',
        'Type in the comment box at the bottom and press Enter.',
        'Each comment shows who wrote it and when.',
        'You can delete your own comments. The project owner can delete any comment.',
      ],
    },
    {
      role: 'Asking the assistant',
      intro: 'Get quick answers about a project without scanning the whole board.',
      steps: [
        'Open a project and click "Ask assistant". You do not need any key or extra account.',
        'Click an example question, or type your own, such as "Which tasks are overdue?" or "What should I work on?".',
        'Read the answer. It is based on the live tasks at that moment.',
        'The assistant only knows this project and only reads data. It never changes a task.',
      ],
    },
  ],

  steps: [
    { title: 'Create a project', text: 'Name the project and add your teammates by their email address.' },
    { title: 'Add tasks', text: 'Write the task, set a priority and due date, and assign it to a member.' },
    { title: 'Move to Done', text: 'Drag cards across the board as work progresses and track the project percentage.' },
  ],

  stack: [
    ['Frontend', 'React, React Router, Vite'],
    ['Backend', 'Node.js, Express, REST API'],
    ['Database', 'PostgreSQL with raw SQL'],
    ['Security', 'JWT login, bcrypt, membership checks'],
    ['Assistant', 'Built-in question engine, optional Claude AI'],
    ['Testing', 'Automated API tests'],
  ],

  about: [
    'Task Board is a full-stack project that models how a software team tracks work: projects, members, tasks that move through stages, and discussion on each task.',
    'It was built to practise relational data with several linked tables, access control based on membership, and an interactive interface with drag and drop.',
    'The project also mirrors the development process itself: the same To Do, In Progress and Done flow that teams use in tools such as Jira.',
  ],

  developer: {
    name: 'Kunal Soni',
    role: 'Full Stack Developer (React, Node.js)',
    bio: 'Full stack developer from Vadodara who builds business web applications with React, Node.js, SQL and MongoDB. These three projects cover warehouse stock, shipment tracking and team task management. Looking for a trainee role where I can learn on real products.',
    email: 'ks6653740@gmail.com',
    github: 'https://github.com/kunalsoni20',
    linkedin: 'https://www.linkedin.com/in/kunalsoni05/',
    location: 'Vadodara, Gujarat, India',
  },
};
