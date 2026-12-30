import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SubjectPageClient from './subject-client'

const subjectData: Record<
  string,
  { name: string; fullName: string; description: string }
> = {
  mathematics: {
    name: 'Mathematics',
    fullName: 'Engineering Mathematics',
    description: 'Calculus, Linear Algebra, Differential Equations, Numerical Methods',
  },
  physics: {
    name: 'Physics',
    fullName: 'Engineering Physics',
    description: 'Mechanics, Thermodynamics, Optics, Electromagnetics',
  },
  chemistry: {
    name: 'Chemistry',
    fullName: 'Engineering Chemistry',
    description: 'Organic, Inorganic, Physical Chemistry, Materials Science',
  },
  calculus: {
    name: 'Calculus',
    fullName: 'Calculus for Engineers',
    description: 'Differentiation, Integration, Series, Multivariable Calculus',
  },
  'linear-algebra': {
    name: 'Linear Algebra',
    fullName: 'Linear Algebra and Matrix Theory',
    description: 'Matrices, Vectors, Eigenvalues, Linear Transformations',
  },
  'probability-statistics': {
    name: 'Probability & Statistics',
    fullName: 'Probability and Statistics',
    description: 'Random Variables, Distributions, Hypothesis Testing',
  },
  'discrete-mathematics': {
    name: 'Discrete Mathematics',
    fullName: 'Discrete Mathematics and Graph Theory',
    description: 'Sets, Relations, Graph Theory, Combinatorics',
  },
  'computer-science': {
    name: 'Computer Science',
    fullName: 'Computer Science & Engineering',
    description: 'Programming, Algorithms, Data Structures, Architecture',
  },
  'data-structures': {
    name: 'Data Structures',
    fullName: 'Data Structures and Algorithms',
    description: 'Arrays, Linked Lists, Trees, Graphs, Sorting',
  },
  'database-systems': {
    name: 'DBMS',
    fullName: 'Database Management Systems',
    description: 'SQL, ER Diagrams, Normalization, Transactions',
  },
  'operating-systems': {
    name: 'Operating Systems',
    fullName: 'Operating Systems',
    description: 'Process Management, Memory, File Systems, Scheduling',
  },
  'computer-networks': {
    name: 'Computer Networks',
    fullName: 'Computer Networks',
    description: 'OSI Model, TCP/IP, Routing, Network Security',
  },
  'computer-architecture': {
    name: 'Computer Architecture',
    fullName: 'Computer Architecture and Organization',
    description: 'CPU Design, Memory Hierarchy, Pipelining, RISC/CISC',
  },
  'theory-of-computation': {
    name: 'Theory of Computation',
    fullName: 'Theory of Computation',
    description: 'Automata, Regular Languages, Context-Free Grammars, Turing Machines',
  },
  'compiler-design': {
    name: 'Compiler Design',
    fullName: 'Compiler Design',
    description: 'Lexical Analysis, Parsing, Code Generation, Optimization',
  },
  'software-engineering': {
    name: 'Software Engineering',
    fullName: 'Software Engineering',
    description: 'SDLC, Agile, Testing, Design Patterns, UML',
  },
  'machine-learning': {
    name: 'Machine Learning',
    fullName: 'Machine Learning',
    description: 'Supervised, Unsupervised, Neural Networks, Model Evaluation',
  },
  'artificial-intelligence': {
    name: 'AI',
    fullName: 'Artificial Intelligence',
    description: 'Search Algorithms, Knowledge Representation, Expert Systems, NLP',
  },
  'deep-learning': {
    name: 'Deep Learning',
    fullName: 'Deep Learning',
    description: 'CNNs, RNNs, Transformers, GANs, Neural Network Architectures',
  },
  'data-mining': {
    name: 'Data Mining',
    fullName: 'Data Mining',
    description: 'Pattern Recognition, Association Rules, Clustering, Classification',
  },
  'digital-electronics': {
    name: 'Digital Electronics',
    fullName: 'Digital Electronics and Logic Design',
    description: 'Boolean Algebra, Logic Gates, Flip-Flops, Sequential Circuits',
  },
  microprocessors: {
    name: 'Microprocessors',
    fullName: 'Microprocessors and Microcontrollers',
    description: '8085, 8086, Assembly Programming, Interfacing',
  },
  'vlsi-design': {
    name: 'VLSI Design',
    fullName: 'VLSI System Design',
    description: 'CMOS, Layout Design, Verilog, FPGA',
  },
  'signals-systems': {
    name: 'Signals & Systems',
    fullName: 'Signals and Systems',
    description: 'Fourier Transform, Laplace Transform, Z-Transform, Filters',
  },
  'embedded-systems': {
    name: 'Embedded Systems',
    fullName: 'Embedded Systems Design',
    description: 'Microcontrollers, RTOS, IoT, Sensor Interfacing',
  },
  'web-technologies': {
    name: 'Web Technologies',
    fullName: 'Web Technologies',
    description: 'HTML, CSS, JavaScript, Backend Development, APIs',
  },
  'information-security': {
    name: 'Information Security',
    fullName: 'Information Security',
    description: 'Security Principles, Risk Management, Access Control',
  },
  cryptography: {
    name: 'Cryptography',
    fullName: 'Cryptography and Network Security',
    description: 'Encryption, Hashing, Digital Signatures, PKI',
  },
  'cloud-computing': {
    name: 'Cloud Computing',
    fullName: 'Cloud Computing',
    description: 'AWS, Azure, Virtualization, Containers, Serverless',
  },
  'internet-of-things': {
    name: 'IoT',
    fullName: 'Internet of Things',
    description: 'Sensors, Protocols, Edge Computing, Smart Systems',
  },
  'big-data': {
    name: 'Big Data',
    fullName: 'Big Data Analytics',
    description: 'Hadoop, Spark, MapReduce, Data Pipelines',
  },
}

interface SubjectPageProps {
  params: Promise<{ subject: string }>
}

export async function generateMetadata({ params }: SubjectPageProps): Promise<Metadata> {
  const { subject } = await params
  const data = subjectData[subject]

  if (!data) {
    return { title: 'subject not found' }
  }

  const title = `${data.name} past papers`
  const description = `FAT, CAT, and quiz past papers for ${data.fullName}.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://everything-assistant.com/features/past-papers/subject/${subject}`,
    },
    alternates: {
      canonical: `https://everything-assistant.com/features/past-papers/subject/${subject}`,
    },
  }
}

export async function generateStaticParams() {
  return Object.keys(subjectData).map(subject => ({ subject }))
}

export default async function SubjectPapersPage({ params }: SubjectPageProps) {
  const { subject } = await params
  const data = subjectData[subject]

  if (!data) {
    notFound()
  }

  return <SubjectPageClient subject={subject} data={data} />
}
