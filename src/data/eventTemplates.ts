import { EventCategory } from '../types';

export interface EventTemplateItem {
  title: string;
  description: string;
  tags: string[];
  capacity: number;
  fee: number;
  mode: 'offline' | 'online' | 'hybrid';
  rules?: string;
  defaultVenue?: string;
}

export const EVENT_TEMPLATES: Record<string, EventTemplateItem[]> = {
  'AI & Machine Learning': [
    {
      title: 'Deep Learning Workshop: Neural Networks from Scratch',
      description:
        'Master the fundamentals of neural networks and deep learning. This hands-on workshop covers backpropagation, activation functions, and practical implementation using PyTorch. Learn to build and train deep neural networks for real-world applications. Topics include convolutional neural networks, recurrent networks, and attention mechanisms.',
      tags: ['machine learning', 'deep learning', 'neural networks', 'python', 'ai'],
      capacity: 80,
      fee: 500,
      mode: 'offline',
      defaultVenue: 'Advanced Computing Lab, Block B',
      rules:
        '1. Bring your personal laptop with Python 3.10+ and PyTorch pre-installed.\n2. College ID card is mandatory at entry.\n3. Verified student registration pass with UPI transaction confirmation required.',
    },
    {
      title: 'AI Ethics & Responsible Machine Learning',
      description:
        'Explore the ethical implications of artificial intelligence and machine learning systems. Discuss bias detection, fairness metrics, transparency, and responsible AI practices. Learn how to build machine learning models that are fair, accountable, and interpretable. Real-world case studies included.',
      tags: ['artificial intelligence', 'ethics', 'fairness', 'responsible ai'],
      capacity: 60,
      fee: 300,
      mode: 'online',
      defaultVenue: 'Online (Google Meet / Zoom Webinar Link provided after registration)',
      rules:
        '1. Stable internet connection required.\n2. Active webcam participation for breakout group discussions.\n3. Certificate issued to students completing all case evaluations.',
    },
    {
      title: 'Natural Language Processing Bootcamp',
      description:
        'Dive into NLP techniques for text processing, sentiment analysis, and language understanding. Cover tokenization, word embeddings, transformer models, and BERT. Build practical NLP applications including chatbots and text classification systems. Hands-on projects throughout.',
      tags: ['nlp', 'machine learning', 'artificial intelligence', 'deep learning', 'transformers'],
      capacity: 70,
      fee: 600,
      mode: 'hybrid',
      defaultVenue: 'Seminar Hall 3 & Virtual Live Stream',
      rules:
        '1. Basic proficiency in Python and NumPy recommended.\n2. Code exercises hosted on Google Colab.\n3. Digital submission of project notebook before 10 PM.',
    },
    {
      title: 'Computer Vision Masterclass',
      description:
        'Comprehensive course on computer vision using OpenCV and PyTorch. Topics include image processing, feature detection, object detection, face recognition, and image segmentation. Build real-world vision applications. Perfect for those interested in deep learning and visual AI.',
      tags: ['computer vision', 'machine learning', 'deep learning', 'image processing'],
      capacity: 75,
      fee: 700,
      mode: 'offline',
      defaultVenue: 'Robotics & Vision Research Lab, Tech Tower',
      rules:
        '1. Laptops with minimum 8GB RAM recommended.\n2. Webcam required for live edge inference experiments.\n3. All project code must be original.',
    },
    {
      title: 'Reinforcement Learning: Building Intelligent Agents',
      description:
        'Learn reinforcement learning algorithms and build intelligent autonomous agents. Cover Q-learning, policy gradients, actor-critic methods, and multi-agent systems. Implement agents that learn to play games and solve complex problems. Advanced machine learning techniques explained clearly.',
      tags: ['reinforcement learning', 'machine learning', 'artificial intelligence', 'algorithms'],
      capacity: 50,
      fee: 800,
      mode: 'online',
      defaultVenue: 'Online Discord Sandbox & Live Stream',
      rules:
        '1. Gymnasium / PyTorch setup guide shared 48 hours prior.\n2. Live leaderboard for training agents against game environments.\n3. Cash prizes for the highest benchmark scores.',
    },
  ],

  'Web Development': [
    {
      title: 'Full-Stack Web Development with React & Node.js',
      description:
        'Master modern full-stack web development using React for frontend and Node.js for backend. Cover component design, state management, REST APIs, databases, and deployment. Build scalable, production-ready web applications. Includes project-based learning with real-world scenarios.',
      tags: ['web development', 'frontend', 'backend', 'javascript', 'react'],
      capacity: 100,
      fee: 400,
      mode: 'offline',
      defaultVenue: 'Innovation Hub, Main Campus',
      rules:
        '1. Individual or 2-member teams allowed.\n2. Projects must be pushed to a public GitHub repo.\n3. Final deployment on Vercel/Netlify required for judging.',
    },
    {
      title: 'Advanced CSS & UI Design for Web',
      description:
        'Create stunning, responsive user interfaces with advanced CSS techniques. Topics include flexbox, grid layout, animations, transitions, and modern design patterns. Learn UX principles and accessibility standards. Build beautiful websites that work on all devices.',
      tags: ['frontend', 'css', 'ui design', 'web development', 'ux'],
      capacity: 90,
      fee: 300,
      mode: 'online',
      defaultVenue: 'Virtual Design Theater (Stream & CodePen)',
      rules:
        '1. Submissions must adhere to WCAG AA accessibility standards.\n2. Pure CSS animations encouraged.\n3. Live showcase and peer feedback session at the end.',
    },
    {
      title: 'Backend API Development: REST & GraphQL',
      description:
        'Design and build robust backend APIs using REST and GraphQL. Learn database design, authentication, caching, and performance optimization. Cover error handling, versioning, and API security. Deploy APIs to production with confidence.',
      tags: ['backend', 'api', 'database', 'web development', 'graphql'],
      capacity: 70,
      fee: 500,
      mode: 'hybrid',
      defaultVenue: 'Auditorium 2 & Online Dev Server',
      rules:
        '1. API schema documentation (OpenAPI / GraphQL SDL) mandatory.\n2. Postman collection or GraphiQL explorer required for verification.\n3. Stress tests run against standard test suite.',
    },
    {
      title: 'Web Performance & Optimization Intensive',
      description:
        'Optimize web applications for speed and performance. Topics include bundling, caching strategies, lazy loading, code splitting, and monitoring. Learn tools like Webpack, Lighthouse, and Chrome DevTools. Significant performance improvements guaranteed.',
      tags: ['web development', 'performance', 'optimization', 'frontend', 'tools'],
      capacity: 60,
      fee: 400,
      mode: 'online',
      defaultVenue: 'Online Workshop Arena',
      rules:
        '1. Participants benchmark provided slow codebase.\n2. Scoring based on Lighthouse performance score improvement and bundle size reduction.\n3. Must explain trade-offs during live review.',
    },
  ],

  'Data Science': [
    {
      title: 'Data Science Fundamentals: Statistics to Machine Learning',
      description:
        'Build a strong foundation in data science. Cover statistical concepts, exploratory data analysis, feature engineering, and machine learning basics. Use Python libraries like pandas, numpy, and scikit-learn. Hands-on projects with real datasets included.',
      tags: ['data science', 'statistics', 'python', 'machine learning', 'analytics'],
      capacity: 85,
      fee: 450,
      mode: 'offline',
      defaultVenue: 'Central Computing Center, Hall A',
      rules:
        '1. Datasets provided at the start of the session.\n2. Code must include clear explanatory Markdown comments.\n3. Evaluated on metric accuracy and analytical clarity.',
    },
    {
      title: 'Advanced Data Visualization with Python',
      description:
        'Master data visualization techniques to tell compelling stories with data. Learn matplotlib, seaborn, plotly, and interactive visualization libraries. Understand visual perception and design principles. Create publication-quality graphics and dashboards.',
      tags: ['data science', 'visualization', 'analytics', 'python', 'storytelling'],
      capacity: 65,
      fee: 350,
      mode: 'online',
      defaultVenue: 'Online Interactive Stream (Streamlit / Plotly)',
      rules:
        '1. Interactive dashboard submission using Streamlit or Dash.\n2. Proper color palette accessibility and data source attribution required.',
    },
    {
      title: 'Time Series Analysis & Forecasting',
      description:
        'Learn to analyze and forecast time series data using ARIMA, exponential smoothing, and machine learning methods. Applications in stock prediction, demand forecasting, and anomaly detection. Real-world datasets and case studies throughout.',
      tags: ['data science', 'analytics', 'forecasting', 'python', 'statistics'],
      capacity: 50,
      fee: 500,
      mode: 'hybrid',
      defaultVenue: 'Statistics Lab & Live Stream',
      rules:
        '1. Backtesting on holdout validation split required.\n2. Avoid lookahead data leakage.\n3. Best RMSE / MAPE benchmark wins bonus prize.',
    },
    {
      title: 'Big Data Processing with Apache Spark',
      description:
        'Handle massive datasets efficiently using Apache Spark. Learn distributed computing concepts, RDD, DataFrames, and SQL. Process data at scale with Spark MLlib for machine learning. Deploy and optimize Spark jobs.',
      tags: ['data science', 'big data', 'spark', 'distributed computing', 'analytics'],
      capacity: 55,
      fee: 600,
      mode: 'online',
      defaultVenue: 'Cloud Cluster Environment (JupyterHub)',
      rules:
        '1. Cloud compute cluster credentials provided to verified participants.\n2. Job execution optimization metrics evaluated.\n3. Honor code on individual query submissions.',
    },
  ],

  'Cloud & DevOps': [
    {
      title: 'AWS Essentials: EC2, S3, and RDS',
      description:
        'Get started with Amazon Web Services. Cover core services: EC2 for computing, S3 for storage, RDS for databases. Learn security best practices, cost optimization, and monitoring. Hands-on labs with real AWS environment.',
      tags: ['cloud computing', 'aws', 'devops', 'infrastructure'],
      capacity: 95,
      fee: 400,
      mode: 'hybrid',
      defaultVenue: 'Cloud Computing Lab & Live Portal',
      rules:
        '1. AWS sandbox accounts provided for duration of event.\n2. Must clean up test resources following security instructions.\n3. Follow IAM principle of least privilege.',
    },
    {
      title: 'Kubernetes & Container Orchestration',
      description:
        'Master container orchestration with Kubernetes. Learn pods, deployments, services, and persistent volumes. Deploy microservices at scale. Cover networking, security, and resource management. Real-world deployment scenarios included.',
      tags: ['kubernetes', 'devops', 'containers', 'infrastructure', 'cloud computing'],
      capacity: 60,
      fee: 550,
      mode: 'offline',
      defaultVenue: 'DevOps Center, Engineering Block C',
      rules:
        '1. Docker and Minikube / Kind experience helpful.\n2. Rolling zero-downtime deployment test conducted during assessment.\n3. Bring laptop with virtualization enabled in BIOS.',
    },
    {
      title: 'CI/CD Pipelines & Automation',
      description:
        'Build automated deployment pipelines using Jenkins, GitLab CI, and GitHub Actions. Learn continuous integration and continuous deployment best practices. Automate testing, building, and releasing. Reduce manual work and increase reliability.',
      tags: ['devops', 'ci/cd', 'automation', 'infrastructure', 'tools'],
      capacity: 70,
      fee: 450,
      mode: 'online',
      defaultVenue: 'Online Developer Workspace',
      rules:
        '1. Automated test pipeline must pass lint, unit tests, and security scanning.\n2. Zero secrets committed to Git history.\n3. Pipeline execution time under 4 minutes scored highest.',
    },
    {
      title: 'Infrastructure as Code with Terraform',
      description:
        'Manage cloud infrastructure programmatically using Terraform. Learn to define, provision, and manage cloud resources as code. Version control your infrastructure. Deploy to AWS, Azure, and GCP with the same tools.',
      tags: ['infrastructure', 'devops', 'cloud computing', 'terraform', 'automation'],
      capacity: 50,
      fee: 500,
      mode: 'online',
      defaultVenue: 'Virtual Cloud Auditorium',
      rules:
        '1. Terraform state file management best practices required.\n2. DRY modular architecture rewarded.\n3. Final plan & apply demonstration evaluated.',
    },
  ],

  'Mobile Development': [
    {
      title: 'Flutter App Development: From Zero to Hero',
      description:
        'Learn cross-platform mobile development with Flutter. Build beautiful, fast mobile apps for iOS and Android. Cover widgets, state management, navigation, and APIs. Deploy to app stores. Perfect for beginners and experienced developers.',
      tags: ['mobile apps', 'flutter', 'app development', 'android', 'ios'],
      capacity: 75,
      fee: 500,
      mode: 'offline',
      defaultVenue: 'Mobile App Incubator, Block D',
      rules:
        '1. Flutter SDK and Android Studio / VS Code configured beforehand.\n2. Android phone or iOS simulator for live testing.\n3. Teams of up to 2 students allowed.',
    },
    {
      title: 'React Native & Expo Mobile Sprint',
      description:
        'Build native iOS and Android apps with React Native, TypeScript, and Expo. Implement offline caching, secure biometric authentication, push notifications, and high-performance list rendering.',
      tags: ['react native', 'mobile apps', 'expo', 'typescript', 'frontend'],
      capacity: 70,
      fee: 450,
      mode: 'hybrid',
      defaultVenue: 'Software Engineering Lab 4 & Remote Link',
      rules:
        '1. Install Expo Go app on mobile device.\n2. TypeScript strict mode must be preserved.\n3. Offline resilience test conducted during demo.',
    },
    {
      title: 'Android Modern Architecture with Jetpack Compose',
      description:
        'Construct modern native Android applications using Kotlin, Jetpack Compose, Coroutines, Flow, and clean MVVM architecture. Learn Room database persistence and Material You adaptive design.',
      tags: ['android', 'kotlin', 'jetpack compose', 'mobile apps'],
      capacity: 65,
      fee: 400,
      mode: 'offline',
      defaultVenue: 'Android Development Lab, Tech Center',
      rules:
        '1. Android Studio Hedgehog or newer required.\n2. Must support minimum SDK 26 (Android 8.0+).\n3. Showcase reactive UI with smooth 60fps animations.',
    },
  ],

  'Cyber Security': [
    {
      title: 'Zero-Day CTF (Capture the Flag) Championship',
      description:
        'A high-intensity 24-hour inter-college cybersecurity capture the flag competition. Solve challenges in cryptography, reverse engineering, web exploitation, binary analysis, and digital forensics.',
      tags: ['cyber security', 'ctf', 'cryptography', 'ethical hacking', 'forensics'],
      capacity: 120,
      fee: 250,
      mode: 'online',
      defaultVenue: 'Secured CTF Portal & Discord War Room',
      rules:
        '1. Teams of 1 to 4 students from accredited colleges.\n2. Attacking platform infrastructure leads to immediate disqualification.\n3. Detailed write-ups required for top 3 prize verification.',
    },
    {
      title: 'Ethical Hacking & Web Penetration Testing',
      description:
        'Hands-on workshop exploring the OWASP Top 10 vulnerabilities, Burp Suite proxy interception, SQL injection, Cross-Site Scripting (XSS), and privilege escalation tactics.',
      tags: ['cyber security', 'ethical hacking', 'penetration testing', 'owasp'],
      capacity: 80,
      fee: 450,
      mode: 'offline',
      defaultVenue: 'Cyber Defense Center, Lab C',
      rules:
        '1. Strictly practice on isolated target range provided by organizers.\n2. Signed responsible disclosure agreement on arrival.\n3. Valid student photo ID required.',
    },
  ],

  Robotics: [
    {
      title: 'Autonomous Mobile Robotics with ROS 2',
      description:
        'Hands-on robotics engineering using ROS 2 (Robot Operating System), LiDAR sensor fusion, SLAM navigation, and obstacle avoidance simulation with Gazebo and RViz.',
      tags: ['robotics', 'ros2', 'lidar', 'slam', 'simulation', 'python'],
      capacity: 60,
      fee: 600,
      mode: 'offline',
      defaultVenue: 'Robotics Prototyping Workshop, Arena 1',
      rules:
        '1. Ubuntu 22.04 LTS (native or dual boot recommended).\n2. Hardware safety protocols strictly enforced around robotic rigs.\n3. Robot kits provided during workshop hours.',
    },
    {
      title: 'IoT & Smart Connected Systems with ESP32',
      description:
        'Build connected embedded hardware projects using ESP32 microcontrollers, MQTT messaging protocols, real-time edge sensors, and cloud telemetry dashboard integration.',
      tags: ['robotics', 'iot', 'esp32', 'embedded systems', 'c++'],
      capacity: 75,
      fee: 400,
      mode: 'hybrid',
      defaultVenue: 'Electronics & Microcontroller Lab 2',
      rules:
        '1. Microcontroller development board provided for offline attendees.\n2. Code exercises use C++ / Arduino IDE / PlatformIO.\n3. Keep wire harnesses neat and insulated.',
    },
  ],

  Design: [
    {
      title: 'Designathon: 36-Hour Inter-College Product Sprint',
      description:
        'Compete in an intense inter-collegiate design marathon. Solve real-world problem statements through user empathy research, information architecture, wireframing, and Figma prototypes.',
      tags: ['design', 'ui/ux', 'figma', 'product design', 'designathon'],
      capacity: 90,
      fee: 300,
      mode: 'hybrid',
      defaultVenue: 'Design Studio 1 & Virtual Collaboration Space',
      rules:
        '1. Teams of 2 to 3 designers.\n2. Interactive Figma prototype link must be submitted before deadline.\n3. Original assets only; disclose any pre-existing component kits.',
    },
    {
      title: 'Design Systems & Micro-Interactions in Figma',
      description:
        'Learn to architect scalable enterprise design systems in Figma. Master tokenized variables, component variants, auto-layout 5.0, and delightful micro-interactions for web and mobile.',
      tags: ['design', 'figma', 'design systems', 'ui', 'micro-interactions'],
      capacity: 80,
      fee: 350,
      mode: 'online',
      defaultVenue: 'Live Interactive Figma Classroom',
      rules:
        '1. Free educational Figma account required.\n2. Active participation in design critique sessions.\n3. Certificate upon portfolio project submission.',
    },
  ],

  Cultural: [
    {
      title: 'Confluence: Annual Inter-College Cultural Fest',
      description:
        'Flagship inter-collegiate cultural fest celebrating music, dance, dramatic arts, photography, and literary competitions with students from over 40 colleges across the state.',
      tags: ['cultural', 'fest', 'music', 'dance', 'drama', 'photography'],
      capacity: 350,
      fee: 150,
      mode: 'offline',
      defaultVenue: 'Open Air Campus Amphitheater & Student Union',
      rules:
        '1. College ID and registration QR pass required at entrance gate.\n2. Decorum and campus safety guidelines must be respected.\n3. Pre-registration mandatory for all competitive stages.',
    },
    {
      title: 'Acoustic Unplugged: Live Music & Open Mic Night',
      description:
        'An evening of acoustic solo and band performances, beatboxing, poetry slam, and open mic collaborations under the campus amphitheater.',
      tags: ['cultural', 'music', 'acoustic', 'open mic', 'arts'],
      capacity: 150,
      fee: 100,
      mode: 'offline',
      defaultVenue: 'Campus Central Plaza Amphitheater',
      rules:
        '1. Slot registration is on a first-come, first-served basis.\n2. Acoustic instruments only (amplified inputs provided by sound crew).\n3. 7 minutes maximum stage time per performer.',
    },
  ],
};

/**
 * Maps template category names to application EventCategory enum
 */
export function mapTemplateCategoryToAppCategory(templateCategory: string): EventCategory {
  switch (templateCategory) {
    case 'AI & Machine Learning':
    case 'Data Science':
      return 'AI/ML';
    case 'Web Development':
    case 'Cloud & DevOps':
    case 'Mobile Development':
      return 'Web Dev';
    case 'Cyber Security':
      return 'Cyber Security';
    case 'Robotics':
      return 'Robotics';
    case 'Design':
      return 'Design';
    case 'Cultural':
      return 'Cultural';
    default:
      return 'AI/ML';
  }
}
