
export const dashboardStats = [
  {
    title: "Total Projects",
    value: "24",
    change: "+12%",
    description: "Compared to last month",
    icon: "folder",
  },
  {
    title: "Active Tasks",
    value: "128",
    change: "+8%",
    description: "Currently in progress",
    icon: "check-square",
  },
  {
    title: "Overdue Tasks",
    value: "12",
    change: "-4%",
    description: "Needs immediate attention",
    icon: "alert",
  },
  {
    title: "Team Members",
    value: "36",
    change: "+3",
    description: "Across all departments",
    icon: "users",
  },
];

export const projects = [
  {
    id: "PRJ-001",
    name: "Website Redesign",
    description: "Redesign the company website and improve user experience.",
    progress: 75,
    status: "In Progress",
    priority: "High",
    dueDate: "Dec 20, 2026",
    team: ["JD", "AS", "MK"],
    color: "blue",
  },
  {
    id: "PRJ-002",
    name: "Mobile Application",
    description: "Develop the next-generation mobile application.",
    progress: 45,
    status: "In Progress",
    priority: "Medium",
    dueDate: "Dec 28, 2026",
    team: ["RK", "SP", "JD"],
    color: "violet",
  },
  {
    id: "PRJ-003",
    name: "CRM Integration",
    description: "Integrate CRM services into the business platform.",
    progress: 90,
    status: "Near Completion",
    priority: "High",
    dueDate: "Dec 17, 2026",
    team: ["AS", "MK"],
    color: "emerald",
  },
];

export const tasks = [
  {
    id: "TSK-101",
    title: "Create homepage wireframes",
    project: "Website Redesign",
    assignee: "John Doe",
    initials: "JD",
    priority: "High",
    status: "In Progress",
    dueDate: "Dec 15",
  },
  {
    id: "TSK-102",
    title: "Implement authentication API",
    project: "Mobile Application",
    assignee: "Sarah Patel",
    initials: "SP",
    priority: "High",
    status: "Review",
    dueDate: "Dec 16",
  },
  {
    id: "TSK-103",
    title: "Review database schema",
    project: "CRM Integration",
    assignee: "Alex Smith",
    initials: "AS",
    priority: "Medium",
    status: "Completed",
    dueDate: "Dec 14",
  },
  {
    id: "TSK-104",
    title: "Prepare integration tests",
    project: "Mobile Application",
    assignee: "Michael Kim",
    initials: "MK",
    priority: "Low",
    status: "To Do",
    dueDate: "Dec 19",
  },
];

export const activities = [
  {
    id: 1,
    user: "John Doe",
    initials: "JD",
    action: "completed a milestone in",
    target: "Website Redesign",
    time: "10 minutes ago",
  },
  {
    id: 2,
    user: "Sarah Patel",
    initials: "SP",
    action: "created a new task in",
    target: "Mobile Application",
    time: "35 minutes ago",
  },
  {
    id: 3,
    user: "Alex Smith",
    initials: "AS",
    action: "commented on",
    target: "CRM Integration",
    time: "1 hour ago",
  },
  {
    id: 4,
    user: "Michael Kim",
    initials: "MK",
    action: "updated the status of",
    target: "Mobile Application",
    time: "2 hours ago",
  },
];

export const teamMembers = [
  { name: "John Doe", role: "Project Manager", initials: "JD", tasks: 12 },
  { name: "Sarah Patel", role: "Frontend Developer", initials: "SP", tasks: 8 },
  { name: "Alex Smith", role: "Backend Developer", initials: "AS", tasks: 10 },
  { name: "Michael Kim", role: "UI/UX Designer", initials: "MK", tasks: 6 },
];
