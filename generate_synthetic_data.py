"""Synthetic data generator for Careera event recommendation platform.

Generates users, events, and realistic registrations.
Uses fixed random seed for reproducibility.
"""

from datetime import datetime, timedelta
import csv
import os
import random

# Fixed seed for reproducibility
RANDOM_SEED = 42
random.seed(RANDOM_SEED)

# Configuration
NUM_USERS = 135
NUM_EVENTS = 35
TARGET_REGISTRATIONS = 2500

USER_PERSONAS = [
    (
        "AI Enthusiast",
        [
            "machine learning",
            "artificial intelligence",
            "deep learning",
            "neural networks",
        ],
        ["data science", "research"],
        0.28,
    ),
    (
        "Web Developer",
        ["web development", "frontend", "backend", "javascript", "fullstack"],
        ["coding", "software engineering"],
        0.24,
    ),
    (
        "Data Scientist",
        [
            "data science",
            "analytics",
            "visualization",
            "python",
            "statistics",
        ],
        ["machine learning"],
        0.22,
    ),
    (
        "Cloud Engineer",
        [
            "cloud computing",
            "devops",
            "aws",
            "kubernetes",
            "infrastructure",
        ],
        ["software engineering"],
        0.12,
    ),
    (
        "Mobile Developer",
        ["mobile apps", "ios", "android", "flutter", "react native"],
        ["coding"],
        0.08,
    ),
    (
        "Startup Founder",
        ["entrepreneurship", "startups", "business", "innovation"],
        ["leadership"],
        0.06,
    ),
]

# Event templates by category
EVENT_TEMPLATES = {
    "AI & Machine Learning": [
        {
            "title": "Deep Learning Workshop: Neural Networks from Scratch",
            "description": (
                "Master the fundamentals of neural networks and deep learning."
                " This hands-on workshop covers backpropagation, activation"
                " functions, and practical implementation using PyTorch. Learn"
                " to build and train deep neural networks for real-world"
                " applications. Topics include convolutional neural networks,"
                " recurrent networks, and attention mechanisms."
            ),
            "tags": [
                "machine learning",
                "deep learning",
                "neural networks",
                "python",
                "ai",
            ],
            "capacity": 80,
            "fee": 500,
            "mode": "offline",
        },
        {
            "title": "AI Ethics & Responsible Machine Learning",
            "description": (
                "Explore the ethical implications of artificial intelligence"
                " and machine learning systems. Discuss bias detection, fairness"
                " metrics, transparency, and responsible AI practices. Learn"
                " how to build machine learning models that are fair,"
                " accountable, and interpretable. Real-world case studies"
                " included."
            ),
            "tags": [
                "artificial intelligence",
                "ethics",
                "fairness",
                "responsible ai",
            ],
            "capacity": 60,
            "fee": 300,
            "mode": "online",
        },
        {
            "title": "Natural Language Processing Bootcamp",
            "description": (
                "Dive into NLP techniques for text processing, sentiment"
                " analysis, and language understanding. Cover tokenization, word"
                " embeddings, transformer models, and BERT. Build practical"
                " NLP applications including chatbots and text classification"
                " systems. Hands-on projects throughout."
            ),
            "tags": [
                "nlp",
                "machine learning",
                "artificial intelligence",
                "deep learning",
                "transformers",
            ],
            "capacity": 70,
            "fee": 600,
            "mode": "hybrid",
        },
        {
            "title": "Computer Vision Masterclass",
            "description": (
                "Comprehensive course on computer vision using OpenCV and"
                " PyTorch. Topics include image processing, feature detection,"
                " object detection, face recognition, and image segmentation."
                " Build real-world vision applications. Perfect for those"
                " interested in deep learning and visual AI."
            ),
            "tags": [
                "computer vision",
                "machine learning",
                "deep learning",
                "image processing",
            ],
            "capacity": 75,
            "fee": 700,
            "mode": "offline",
        },
        {
            "title": "Reinforcement Learning: Building Intelligent Agents",
            "description": (
                "Learn reinforcement learning algorithms and build intelligent"
                " autonomous agents. Cover Q-learning, policy gradients,"
                " actor-critic methods, and multi-agent systems. Implement"
                " agents that learn to play games and solve complex problems."
                " Advanced machine learning techniques explained clearly."
            ),
            "tags": [
                "reinforcement learning",
                "machine learning",
                "artificial intelligence",
                "algorithms",
            ],
            "capacity": 50,
            "fee": 800,
            "mode": "online",
        },
    ],
    "Web Development": [
        {
            "title": "Full-Stack Web Development with React & Node.js",
            "description": (
                "Master modern full-stack web development using React for"
                " frontend and Node.js for backend. Cover component design,"
                " state management, REST APIs, databases, and deployment. Build"
                " scalable, production-ready web applications. Includes"
                " project-based learning with real-world scenarios."
            ),
            "tags": [
                "web development",
                "frontend",
                "backend",
                "javascript",
                "react",
            ],
            "capacity": 100,
            "fee": 400,
            "mode": "offline",
        },
        {
            "title": "Advanced CSS & UI Design for Web",
            "description": (
                "Create stunning, responsive user interfaces with advanced CSS"
                " techniques. Topics include flexbox, grid layout, animations,"
                " transitions, and modern design patterns. Learn UX"
                " principles and accessibility standards. Build beautiful"
                " websites that work on all devices."
            ),
            "tags": ["frontend", "css", "ui design", "web development", "ux"],
            "capacity": 90,
            "fee": 300,
            "mode": "online",
        },
        {
            "title": "Backend API Development: REST & GraphQL",
            "description": (
                "Design and build robust backend APIs using REST and GraphQL."
                " Learn database design, authentication, caching, and"
                " performance optimization. Cover error handling, versioning,"
                " and API security. Deploy APIs to production with confidence."
            ),
            "tags": [
                "backend",
                "api",
                "database",
                "web development",
                "graphql",
            ],
            "capacity": 70,
            "fee": 500,
            "mode": "hybrid",
        },
        {
            "title": "Web Performance & Optimization Intensive",
            "description": (
                "Optimize web applications for speed and performance. Topics"
                " include bundling, caching strategies, lazy loading, code"
                " splitting, and monitoring. Learn tools like Webpack,"
                " Lighthouse, and Chrome DevTools. Significant performance"
                " improvements guaranteed."
            ),
            "tags": [
                "web development",
                "performance",
                "optimization",
                "frontend",
                "tools",
            ],
            "capacity": 60,
            "fee": 400,
            "mode": "online",
        },
    ],
    "Data Science": [
        {
            "title": (
                "Data Science Fundamentals: Statistics to Machine Learning"
            ),
            "description": (
                "Build a strong foundation in data science. Cover statistical"
                " concepts, exploratory data analysis, feature engineering, and"
                " machine learning basics. Use Python libraries like pandas,"
                " numpy, and scikit-learn. Hands-on projects with real datasets"
                " included."
            ),
            "tags": [
                "data science",
                "statistics",
                "python",
                "machine learning",
                "analytics",
            ],
            "capacity": 85,
            "fee": 450,
            "mode": "offline",
        },
        {
            "title": "Advanced Data Visualization with Python",
            "description": (
                "Master data visualization techniques to tell compelling"
                " stories with data. Learn matplotlib, seaborn, plotly, and"
                " interactive visualization libraries. Understand visual"
                " perception and design principles. Create publication-quality"
                " graphics and dashboards."
            ),
            "tags": [
                "data science",
                "visualization",
                "analytics",
                "python",
                "storytelling",
            ],
            "capacity": 65,
            "fee": 350,
            "mode": "online",
        },
        {
            "title": "Time Series Analysis & Forecasting",
            "description": (
                "Learn to analyze and forecast time series data using ARIMA,"
                " exponential smoothing, and machine learning methods."
                " Applications in stock prediction, demand forecasting, and"
                " anomaly detection. Real-world datasets and case studies"
                " throughout."
            ),
            "tags": [
                "data science",
                "analytics",
                "forecasting",
                "python",
                "statistics",
            ],
            "capacity": 50,
            "fee": 500,
            "mode": "hybrid",
        },
        {
            "title": "Big Data Processing with Apache Spark",
            "description": (
                "Handle massive datasets efficiently using Apache Spark. Learn"
                " distributed computing concepts, RDD, DataFrames, and SQL."
                " Process data at scale with Spark MLlib for machine learning."
                " Deploy and optimize Spark jobs."
            ),
            "tags": [
                "data science",
                "big data",
                "spark",
                "distributed computing",
                "analytics",
            ],
            "capacity": 55,
            "fee": 600,
            "mode": "online",
        },
    ],
    "Cloud & DevOps": [
        {
            "title": "AWS Essentials: EC2, S3, and RDS",
            "description": (
                "Get started with Amazon Web Services. Cover core services: EC2"
                " for computing, S3 for storage, RDS for databases. Learn"
                " security best practices, cost optimization, and monitoring."
                " Hands-on labs with real AWS environment."
            ),
            "tags": ["cloud computing", "aws", "devops", "infrastructure"],
            "capacity": 95,
            "fee": 400,
            "mode": "hybrid",
        },
        {
            "title": "Kubernetes & Container Orchestration",
            "description": (
                "Master container orchestration with Kubernetes. Learn pods,"
                " deployments, services, and persistent volumes. Deploy"
                " microservices at scale. Cover networking, security, and"
                " resource management. Real-world deployment scenarios"
                " included."
            ),
            "tags": [
                "kubernetes",
                "devops",
                "containers",
                "infrastructure",
                "cloud computing",
            ],
            "capacity": 60,
            "fee": 550,
            "mode": "offline",
        },
        {
            "title": "CI/CD Pipelines & Automation",
            "description": (
                "Build automated deployment pipelines using Jenkins, GitLab CI,"
                " and GitHub Actions. Learn continuous integration and"
                " continuous deployment best practices. Automate testing,"
                " building, and releasing. Reduce manual work and increase"
                " reliability."
            ),
            "tags": ["devops", "ci/cd", "automation", "infrastructure", "tools"],
            "capacity": 70,
            "fee": 450,
            "mode": "online",
        },
        {
            "title": "Infrastructure as Code with Terraform",
            "description": (
                "Manage cloud infrastructure programmatically using Terraform."
                " Learn to define, provision, and manage cloud resources as"
                " code. Version control your infrastructure. Deploy to AWS,"
                " Azure, and GCP with the same tools."
            ),
            "tags": [
                "infrastructure",
                "devops",
                "cloud computing",
                "terraform",
                "automation",
            ],
            "capacity": 50,
            "fee": 500,
            "mode": "online",
        },
    ],
    "Mobile Development": [
        {
            "title": "Flutter App Development: From Zero to Hero",
            "description": (
                "Learn cross-platform mobile development with Flutter. Build"
                " beautiful, fast mobile apps for iOS and Android. Cover"
                " widgets, state management, navigation, and APIs. Deploy to"
                " app stores. Perfect for beginners and experienced"
                " developers."
            ),
            "tags": [
                "mobile apps",
                "flutter",
                "app development",
                "android",
                "ios",
            ],
            "capacity": 75,
            "fee": 500,
            "mode": "offline",
        },
        {
            "title": "React Native: Build Once, Deploy Everywhere",
            "description": (
                "Use React to build native mobile applications. Learn component"
                " architecture, navigation, native modules, and performance"
                " optimization. Leverage your web development skills for"
                " mobile. Deploy to both iOS and Android seamlessly."
            ),
            "tags": [
                "mobile apps",
                "react native",
                "javascript",
                "app development",
            ],
            "capacity": 65,
            "fee": 450,
            "mode": "hybrid",
        },
        {
            "title": "Native iOS Development with Swift",
            "description": (
                "Build professional iOS applications using Swift. Learn UIKit"
                " and SwiftUI frameworks, navigation, data persistence, and"
                " networking. Understand Apple's design guidelines and best"
                " practices. Published your app on the App Store."
            ),
            "tags": ["ios", "swift", "mobile apps", "app development"],
            "capacity": 55,
            "fee": 550,
            "mode": "online",
        },
    ],
    "Entrepreneurship & Startups": [
        {
            "title": "Startup Idea to MVP: Building Your First Product",
            "description": (
                "Learn the startup journey from ideation to MVP launch. Cover"
                " market validation, business model canvas, and lean startup"
                " methodology. Build and launch a minimum viable product. Get"
                " feedback and iterate quickly. Success stories and failures"
                " discussed."
            ),
            "tags": [
                "entrepreneurship",
                "startups",
                "product",
                "innovation",
                "business",
            ],
            "capacity": 80,
            "fee": 200,
            "mode": "offline",
        },
        {
            "title": "Pitching & Fundraising for Startups",
            "description": (
                "Master the art of pitching to investors. Learn how to craft"
                " compelling narratives, prepare pitch decks, and handle"
                " investor questions. Understand venture capital, angel"
                " investing, and seed funding. Practice with real investors."
            ),
            "tags": [
                "entrepreneurship",
                "startups",
                "fundraising",
                "business",
                "leadership",
            ],
            "capacity": 70,
            "fee": 300,
            "mode": "hybrid",
        },
        {
            "title": "Tech Entrepreneurship Bootcamp",
            "description": (
                "Intensive program for aspiring tech founders. Cover"
                " technology selection, technical due diligence, hiring"
                " engineers, and scaling technology. Learn from successful"
                " tech entrepreneurs. Network with founders and investors."
            ),
            "tags": [
                "entrepreneurship",
                "startups",
                "tech",
                "innovation",
                "business",
            ],
            "capacity": 60,
            "fee": 400,
            "mode": "offline",
        },
    ],
    "Cybersecurity": [
        {
            "title": "Web Application Security: OWASP Top 10",
            "description": (
                "Protect web applications from common attacks. Learn about SQL"
                " injection, XSS, CSRF, and other vulnerabilities. Implement"
                " security best practices in code. Penetration testing and"
                " security testing techniques included."
            ),
            "tags": ["cybersecurity", "security", "web development", "testing"],
            "capacity": 50,
            "fee": 450,
            "mode": "online",
        },
        {
            "title": "Ethical Hacking & Network Security",
            "description": (
                "Learn cybersecurity from a hacker's perspective. Understand"
                " network protocols, encryption, and security tools. Perform"
                " authorized penetration testing. Learn incident response and"
                " threat analysis."
            ),
            "tags": [
                "cybersecurity",
                "hacking",
                "network security",
                "infrastructure",
            ],
            "capacity": 45,
            "fee": 600,
            "mode": "hybrid",
        },
    ],
    "Advanced Topics": [
        {
            "title": "Microservices Architecture & Design Patterns",
            "description": (
                "Design scalable systems using microservices architecture."
                " Learn service decomposition, API gateways, and communication"
                " patterns. Understand consistency models and distributed"
                " transactions. Real-world architectural decisions explained."
            ),
            "tags": [
                "architecture",
                "microservices",
                "software engineering",
                "distributed systems",
            ],
            "capacity": 55,
            "fee": 500,
            "mode": "online",
        },
        {
            "title": "Building Production-Ready Applications",
            "description": (
                "Master the practices needed to ship production applications."
                " Cover logging, monitoring, error handling, and performance"
                " optimization. Learn CI/CD, testing strategies, and"
                " deployment best practices. Real-world incident stories"
                " included."
            ),
            "tags": [
                "software engineering",
                "devops",
                "best practices",
                "production",
            ],
            "capacity": 65,
            "fee": 450,
            "mode": "hybrid",
        },
        {
            "title": "Open Source Contribution Workshop",
            "description": (
                "Learn how to contribute to open source projects effectively."
                " Navigate GitHub workflows, understand community guidelines,"
                " and find projects aligned with your interests. Build"
                " portfolio through real contributions."
            ),
            "tags": [
                "software engineering",
                "open source",
                "collaboration",
                "coding",
            ],
            "capacity": 75,
            "fee": 0,
            "mode": "online",
        },
        {
            "title": "System Design Interview Prep",
            "description": (
                "Prepare for system design interviews at top tech companies."
                " Learn to design scalable systems, handle tradeoffs, and"
                " communicate architecture decisions. Cover databases,"
                " caching, queuing, and load balancing."
            ),
            "tags": [
                "system design",
                "interviews",
                "architecture",
                "software engineering",
            ],
            "capacity": 80,
            "fee": 300,
            "mode": "online",
        },
        {
            "title": "Blockchain & Smart Contracts Fundamentals",
            "description": (
                "Understand blockchain technology and smart contracts. Learn"
                " Ethereum, Solidity, and DeFi concepts. Build decentralized"
                " applications. Understand security considerations and"
                " real-world use cases."
            ),
            "tags": ["blockchain", "web3", "smart contracts", "cryptocurrency"],
            "capacity": 60,
            "fee": 400,
            "mode": "hybrid",
        },
        {
            "title": "IoT & Embedded Systems Workshop",
            "description": (
                "Build IoT applications with microcontrollers and sensors."
                " Learn Arduino, Raspberry Pi, and MQTT protocols. Create"
                " real-world IoT projects. Understand power consumption and"
                " reliability."
            ),
            "tags": ["iot", "embedded systems", "hardware", "electronics"],
            "capacity": 40,
            "fee": 550,
            "mode": "offline",
        },
        {
            "title": "GraphQL: Advanced API Design",
            "description": (
                "Master GraphQL for modern API development. Learn query"
                " language, mutations, subscriptions, and federation."
                " Understand performance optimization and caching strategies."
                " Compare with REST and make informed choices."
            ),
            "tags": ["graphql", "api", "backend", "web development"],
            "capacity": 50,
            "fee": 400,
            "mode": "online",
        },
        {
            "title": "Testing Strategies for Large Codebases",
            "description": (
                "Develop comprehensive testing strategies for complex systems."
                " Learn unit, integration, and end-to-end testing. Cover test"
                " design patterns, test data management, and CI/CD"
                " integration. Improve code quality metrics."
            ),
            "tags": [
                "testing",
                "quality assurance",
                "software engineering",
                "devops",
            ],
            "capacity": 60,
            "fee": 350,
            "mode": "online",
        },
        {
            "title": "Career Growth & Leadership in Tech",
            "description": (
                "Navigate career progression in technology. Learn about"
                " technical leadership, mentoring, and transitioning to"
                " management. Understand negotiation, networking, and personal"
                " branding. Panel with industry leaders."
            ),
            "tags": [
                "career",
                "leadership",
                "professional development",
                "business",
            ],
            "capacity": 100,
            "fee": 200,
            "mode": "hybrid",
        },
        {
            "title": "Functional Programming with Scala",
            "description": (
                "Learn functional programming paradigms using Scala. Understand"
                " immutability, pure functions, and monads. Build scalable"
                " applications with FP principles. Combines OOP and FP"
                " concepts."
            ),
            "tags": [
                "functional programming",
                "scala",
                "software engineering",
                "backend",
            ],
            "capacity": 45,
            "fee": 450,
            "mode": "online",
        },
    ],
}

FIRST_NAMES = [
    "Rajesh",
    "Priya",
    "Amit",
    "Neha",
    "Arjun",
    "Divya",
    "Rohan",
    "Aisha",
    "Vikram",
    "Sana",
    "Aditya",
    "Pooja",
    "Siddharth",
    "Ananya",
    "Varun",
    "Isha",
    "Karan",
    "Disha",
    "Nikhil",
    "Zara",
    "Abhishek",
    "Shreya",
    "Aman",
    "Riya",
    "Deepak",
    "Anjali",
    "Shaurya",
    "Megha",
    "Aryan",
    "Sara",
    "Ashok",
    "Priyanka",
    "Manish",
    "Aadhya",
    "Rahul",
    "Naina",
    "Harshit",
    "Aparna",
    "Yash",
    "Sakshi",
    "Suresh",
    "Bhavna",
    "Pankaj",
    "Swati",
    "Anand",
    "Tanvi",
    "Gaurav",
    "Seema",
    "Sandeep",
    "Anya",
    "Mahesh",
    "Renu",
    "Naveen",
    "Pooja",
    "Ravi",
    "Kavya",
    "Sujit",
    "Prerna",
    "Dhruv",
    "Simran",
]

LAST_NAMES = [
    "Sharma",
    "Patel",
    "Kumar",
    "Singh",
    "Gupta",
    "Verma",
    "Rao",
    "Malhotra",
    "Bhat",
    "Iyer",
    "Desai",
    "Nair",
    "Reddy",
    "Menon",
    "Sinha",
    "Mishra",
    "Joshi",
    "Chopra",
    "Bansal",
    "Kapoor",
]

COLLEGES = [
    "IIT Delhi",
    "IIT Bombay",
    "IIT Madras",
    "BITS Pilani",
    "NIT Trichy",
    "Delhi University",
    "Mumbai University",
    "Bangalore Institute of Technology",
    "MIT Manipal",
]

BRANCHES = ["CSE", "IT", "ECE", "Mechanical", "Civil", "Electrical"]

CITY_NAMES = [
    "New Delhi",
    "Mumbai",
    "Bangalore",
    "Chennai",
    "Kolkata",
    "Hyderabad",
]


def generate_events() -> list[dict]:
  """Generate event data from templates."""
  events = []
  event_id = 1

  for category, templates in EVENT_TEMPLATES.items():
    for template in templates:
      events.append({
          "id": event_id,
          "title": template["title"],
          "description": template["description"],
          "category": category,
          "tags": ",".join(template["tags"]),
          "capacity": template["capacity"],
          "fee": template["fee"],
          "mode": template["mode"],
          "location": random.choice(CITY_NAMES),
          "start_date": (
              datetime.now() + timedelta(days=random.randint(5, 180))
          ).strftime("%Y-%m-%d"),
          "organizer_id": random.randint(1, 10),
      })
      event_id += 1

  return events


def generate_users() -> list[dict]:
  """Generate user profiles with interest personas."""
  users = []

  for user_id in range(1, NUM_USERS + 1):
    rand = random.random()
    cumsum = 0
    selected_persona = None
    for persona_name, primary, secondary, prob in USER_PERSONAS:
      cumsum += prob
      if rand < cumsum:
        selected_persona = (persona_name, primary, secondary)
        break

    if selected_persona is None:
      selected_persona = USER_PERSONAS[0]

    persona_name, primary_interests, secondary_interests = selected_persona

    mix_rand = random.random()
    if mix_rand < 0.70:
      interests = primary_interests[: random.randint(2, 4)]
    elif mix_rand < 0.90:
      interests = primary_interests[:2] + secondary_interests[:1]
    else:
      all_interests = []
      for _, p, s, _ in USER_PERSONAS:
        all_interests.extend(p)
        all_interests.extend(s)
      interests = random.sample(
          sorted(set(all_interests)), random.randint(2, 4)  # sorted: set order varies per process (hash seed)
      )

    users.append({
        "id": user_id,
        "email": f"user{user_id}@student.edu",
        "name": f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}",
        "college": random.choice(COLLEGES),
        "branch": random.choice(BRANCHES),
        "year": random.choices([1, 2, 3, 4], weights=[10, 20, 30, 40])[0],
        "interests": ",".join(interests),
        "created_at": (
            datetime.now() - timedelta(days=random.randint(30, 365))
        ).strftime("%Y-%m-%d"),
    })

  return users


def calculate_interest_compatibility(
    user_interests: list[str], event_tags: list[str]
) -> float:
  """Calculate how well a user's interests match an event's tags (0.0 to 1.0)."""
  if not user_interests or not event_tags:
    return 0.0

  matches = len(set(user_interests) & set(event_tags))
  total = len(set(user_interests) | set(event_tags))
  return matches / total if total > 0 else 0.0


def generate_registrations(
    users: list[dict], events: list[dict]
) -> list[dict]:
  """Generate user-event registrations with realistic patterns."""
  registrations = []
  registration_id = 1
  user_event_pairs = set()

  for event in events:
    event_tags = set(tag.strip() for tag in event["tags"].split(","))
    compatibility_scores = []
    for user in users:
      user_interests = set(
          interest.strip() for interest in user["interests"].split(",")
      )
      score = calculate_interest_compatibility(
          list(user_interests), list(event_tags)
      )
      compatibility_scores.append((user["id"], score))

    compatibility_scores.sort(key=lambda x: x[1], reverse=True)
    target_registrations_per_event = int(NUM_USERS * 0.65)

    registered_count = 0
    high_confidence_count = int(target_registrations_per_event * 0.70)
    for user_id, score in compatibility_scores[:high_confidence_count]:
      if registered_count >= target_registrations_per_event:
        break
      if (user_id, event["id"]) not in user_event_pairs:
        user_event_pairs.add((user_id, event["id"]))
        registrations.append({
            "id": registration_id,
            "user_id": user_id,
            "event_id": event["id"],
            "registered_at": (
                datetime.now() - timedelta(days=random.randint(1, 30))
            ).strftime("%Y-%m-%d"),
            "attended": random.random() < 0.5,
        })
        registration_id += 1
        registered_count += 1

    medium_confidence_count = int(target_registrations_per_event * 0.25)
    medium_candidates = [
        uid for uid, score in compatibility_scores if 0.15 < score <= 0.6
    ]
    for user_id in random.sample(
        medium_candidates, min(medium_confidence_count, len(medium_candidates))
    ):
      if registered_count >= target_registrations_per_event:
        break
      if (user_id, event["id"]) not in user_event_pairs:
        user_event_pairs.add((user_id, event["id"]))
        registrations.append({
            "id": registration_id,
            "user_id": user_id,
            "event_id": event["id"],
            "registered_at": (
                datetime.now() - timedelta(days=random.randint(1, 30))
            ).strftime("%Y-%m-%d"),
            "attended": random.random() < 0.45,
        })
        registration_id += 1
        registered_count += 1

    random_count = int(target_registrations_per_event * 0.05)
    random_candidates = [
        uid for uid, score in compatibility_scores if score <= 0.15
    ]
    for user_id in random.sample(
        random_candidates, min(random_count, len(random_candidates))
    ):
      if registered_count >= target_registrations_per_event:
        break
      if (user_id, event["id"]) not in user_event_pairs:
        user_event_pairs.add((user_id, event["id"]))
        registrations.append({
            "id": registration_id,
            "user_id": user_id,
            "event_id": event["id"],
            "registered_at": (
                datetime.now() - timedelta(days=random.randint(1, 30))
            ).strftime("%Y-%m-%d"),
            "attended": random.random() < 0.40,
        })
        registration_id += 1
        registered_count += 1

  return registrations


def write_csv(filename: str, data: list[dict], fieldnames: list[str]):
  """Write data to CSV file."""
  # Ensure the target directory exists before saving
  dir_path = os.path.dirname(filename)
  if dir_path:
    os.makedirs(dir_path, exist_ok=True)

  with open(filename, "w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(data)
  print(f"  {filename}: {len(data)} records")


def generate_sql_inserts(
    events: list[dict], users: list[dict], registrations: list[dict]
) -> str:
  """Generate SQL INSERT statements."""
  sql = "-- Auto-generated synthetic data SQL\n"
  sql += f"-- Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
  sql += f"-- Seed: {RANDOM_SEED}\n\n"

  for event in events:
    title_escaped = event["title"].replace("'", "''")
    desc_escaped = event["description"].replace("'", "''")
    sql += (
        "INSERT INTO events (title, description, category, tags, capacity, fee,"
        " mode, location, start_date, organizer_id, created_at) VALUES"
        f" ('{title_escaped}', '{desc_escaped}', '{event['category']}',"
        f" '{event['tags']}', {event['capacity']}, {event['fee']},"
        f" '{event['mode']}', '{event['location']}', '{event['start_date']}',"
        f" {event['organizer_id']}, NOW());\n"
    )

  sql += "\n"
  for user in users:
    name_escaped = user["name"].replace("'", "''")
    sql += (
        "INSERT INTO profiles (id, email, full_name, college, branch, year,"
        f" interests, created_at) VALUES ({user['id']}, '{user['email']}',"
        f" '{name_escaped}', '{user['college']}', '{user['branch']}',"
        f" {user['year']}, '{user['interests']}', '{user['created_at']}');\n"
    )

  sql += "\n"
  for reg in registrations:
    attended = "true" if reg["attended"] else "false"
    sql += (
        "INSERT INTO registrations (user_id, event_id, registered_at,"
        f" attended) VALUES ({reg['user_id']}, {reg['event_id']},"
        f" '{reg['registered_at']}', {attended});\n"
    )

  return sql


def main():
  """Generate all synthetic data and export to CSV files."""
  print("Generating synthetic data...")
  print(f"   Seed: {RANDOM_SEED}")

  # Create output directory
  os.makedirs("data", exist_ok=True)

  events = generate_events()
  users = generate_users()
  registrations = generate_registrations(users, events)

  print("\nWriting CSV files...")
  write_csv(
      "data/synthetic_events.csv",
      events,
      [
          "id",
          "title",
          "description",
          "category",
          "tags",
          "capacity",
          "fee",
          "mode",
          "location",
          "start_date",
          "organizer_id",
      ],
  )
  write_csv(
      "data/synthetic_users.csv",
      users,
      [
          "id",
          "email",
          "name",
          "college",
          "branch",
          "year",
          "interests",
          "created_at",
      ],
  )
  write_csv(
      "data/synthetic_registrations.csv",
      registrations,
      ["id", "user_id", "event_id", "registered_at", "attended"],
  )

  print("\nGenerating SQL migration...")
  sql = generate_sql_inserts(events, users, registrations)
  with open("seed_synthetic_data.sql", "w") as f:
    f.write(sql)
  print("  seed_synthetic_data.sql generated")

  print("\n" + "=" * 60)
  print("SUMMARY")
  print("=" * 60)
  print(f"Events: {len(events)}")
  print(f"  Categories: {len(EVENT_TEMPLATES)}")
  for category, templates in EVENT_TEMPLATES.items():
    print(f"    - {category}: {len(templates)} events")
  print(f"\nUsers: {len(users)}")
  print(f"  Interest personas: {len(USER_PERSONAS)}")
  print(
      "  Average interests per user:"
      f" {sum(len(u['interests'].split(',')) for u in users) / len(users):.1f}"
  )
  print(f"\nRegistrations: {len(registrations)}")
  print(
      "  Avg registrations per event:"
      f" {len(registrations) / len(events):.1f}"
  )
  print(
      "  Attendance rate:"
      f" {sum(1 for r in registrations if r['attended']) / len(registrations) * 100:.1f}%"
  )
  print("=" * 60)

  print("\nDone! Files generated in current directory and data/ subfolder.")


if __name__ == "__main__":
  main()