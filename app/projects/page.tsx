import Link from "next/link";
import { ArrowLeft, Github } from "lucide-react";
import { type ProjectCardData } from "@/components/ProjectFlipCard";
import ProjectsGrid from "@/components/ProjectsGrid";
import TerminalSiteNav from "@/components/TerminalSiteNav";

export const metadata = { title: "Projects | SamJoor.com" };

const projects: ProjectCardData[] = [
  {
    title: "Data Science Capstone",
    image: "/projects/capstone.jpg",
    date: "2026",
    blurb: "A behavior-based malware detection pipeline: cleans a dataset, trains and evaluates scikit-learn models, and generates figures summarizing detection performance.",
    tags: ["Python", "Malware Detection", "scikit-learn", "Modeling"],
    links: [{ label: "GitHub", href: "https://github.com/SamJoor/Data-Science-Capstone" }],
  },
  {
    title: "Oweba",
    image: "/projects/oweba.jpg",
    date: "2026",
    blurb: "A premium web design business I built end to end: marketing site with services, process, and portfolio pages, 3D visuals, and an AI-assisted workflow.",
    tags: ["Next.js", "Three.js", "OpenAI", "Framer Motion"],
    links: [
      { label: "Live", href: "https://oweba.agency" },
      { label: "GitHub", href: "https://github.com/SamJoor/Oweba" },
    ],
  },
  {
    title: "Saints Lawn Maintenance",
    image: "/projects/saints.jpg",
    date: "2026",
    blurb: "A client website built over the summer for a family-owned lawn care and landscaping business in the Greater Houston area, with service info, a photo gallery, and quote requests.",
    tags: ["Next.js", "Client Site", "Vercel"],
    links: [{ label: "Live", href: "https://saintslawnmaintenance.com" }],
  },
  {
    title: "QUPDT Website",
    image: "/projects/qupdt.jpg",
    date: "2025",
    blurb: "A fraternity website project focused on clear information architecture, public presentation, and deployment.",
    tags: ["TypeScript", "Web", "Organization Site", "Vercel"],
    links: [
      { label: "Live", href: "https://ctepsilonphidelts.org" },
      { label: "GitHub", href: "https://github.com/SamJoor/QUPDTwebsite" },
    ],
  },
  {
    title: "QU Poker & Strategy Club App",
    image: "/projects/poker.jpg",
    date: "2026",
    blurb: "Production-oriented Expo/React Native app for a university poker strategy club: member signups, QR check-ins, engagement points, rewards, and practice-match leaderboards, all non-gambling.",
    tags: ["React Native", "Expo", "TypeScript", "Supabase"],
    links: [{ label: "GitHub", href: "https://github.com/SamJoor/QUPOKERAPP" }],
  },
  {
    title: "Chess Minigame",
    image: "/projects/chess.jpg",
    date: "2026",
    blurb: "Chess minigame vs AI opponent that learns each game.",
    tags: ["Next.js", "Chess.js", "AI", "Game Logic"],
    links: [
      { label: "Play", href: "/chess" },
      { label: "GitHub", href: "https://github.com/SamJoor/SamJoorNetwork" },
    ],
  },
  {
    title: "Python Projects",
    image: "/projects/python.jpg",
    date: "2025",
    blurb: "A collection of Python coursework and experiments that show the programming side of the data science track.",
    tags: ["Python", "Scripting", "Coursework", "Problem Solving"],
    links: [{ label: "GitHub", href: "https://github.com/SamJoor/Python-Projects" }],
  },
  {
    title: "Java Projects",
    image: "/projects/java.jpg",
    date: "2025",
    blurb: "Java class projects and practice work, useful as a clean Computer Science signal beside the web and Python work.",
    tags: ["Java", "Computer Science", "OOP", "Coursework"],
    links: [{ label: "GitHub", href: "https://github.com/SamJoor/Java-Projects" }],
  },
];

export default function ProjectsPage() {
  return (
    <main className="site-shell min-h-screen">
      <TerminalSiteNav />
      <div className="container-page site-fit-page projects-fit-page">
        <div className="projects-fit-header">
          <div>
            <Link href="/" className="btn btn-subtle">
              <ArrowLeft className="size-4" />
              Home
            </Link>
            <h1>Project lab</h1>
            <p>
              A working shelf of web apps, data projects, CS coursework, and
              small systems that became more useful than the assignment.
            </p>
          </div>
          <a href="https://github.com/SamJoor" target="_blank" rel="noopener noreferrer" className="btn btn-ink">
            <Github className="size-4" />
            GitHub profile
          </a>
        </div>

        <ProjectsGrid projects={projects} />
      </div>
    </main>
  );
}
