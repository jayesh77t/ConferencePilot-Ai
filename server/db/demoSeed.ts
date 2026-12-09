import type Database from 'better-sqlite3';
import { reconcileEventRegistrationCategories } from '../services/registrationService.ts';

export const DEMO_EVENT_ID = 'evt_global_ai_summit_2027';

export function seedDemoConference(db: Database.Database): void {
  const existing = db.prepare('SELECT id FROM events WHERE id = ?').get(DEMO_EVENT_ID);
  if (existing) {
    reconcileEventRegistrationCategories(db, DEMO_EVENT_ID, { isDemoRepair: true });
    return;
  }

  const now = new Date().toISOString();
  const day1 = '2027-03-18';
  const day2 = '2027-03-19';

  const config = {
    organizationName: 'Synapse Global Forum',
    theme: 'Autonomous Enterprise Intelligence & Resilient Cloud Infrastructure',
    targetAudience: 'CTOs, AI Architects, Platform Engineers, Security Leads, Product Directors',
    industry: 'Enterprise Software & Artificial Intelligence',
    startTime: '09:00',
    endTime: '18:00',
    registrationOpenDate: '2026-12-15',
    registrationCloseDate: '2027-03-15',
    speakerSubmissionDeadline: '2027-01-20',
    agendaPublicationDeadline: '2027-02-10',
    maxRegistrationCapacity: 1100,
    attendeeBreakdown: {
      vip: 120,
      general: 650,
      student: 130,
      speaker: 30,
      staff: 70,
    },
    registrationType: 'Mixed',
    speakerCounts: {
      total: 30,
      keynote: 4,
      guest: 14,
      panelist: 6,
      workshopInstructor: 6,
    },
    defaultSessionDuration: 45,
    trackNames: [
      'AI and Machine Learning',
      'Cloud and DevOps',
      'Cybersecurity',
      'Data Engineering',
    ],
    venueAddress: 'Bengaluru International Exhibition & Convention Centre, Tumkur Road',
    roomSummary: {
      conferenceRooms: 4,
      auditoriums: 1,
      workshopRooms: 2,
      mainStage: true,
      breakoutRooms: 1,
      networkingArea: true,
      diningArea: true,
      accessibility: ['Step-free access', 'Wheelchair seating', 'Live captions', 'Quiet sensory room'],
      equipment: ['4K Laser Projector', 'Wireless Lapel Mics', 'PA Sound System', 'Hybrid Livestream Encoder', '10Gbps Fiber Wi-Fi'],
      internetMbps: 10000,
    },
    budgetOverrides: {},
    additionalInstructions: 'Create a two-day hybrid technology conference with 1,000 attendees, 30 speakers, four parallel tracks, eight rooms, six workshops, and ₹15,00,000 budget.',
    publicRegistrationFields: ['Full Name', 'Email', 'Organization', 'Category', 'Dietary Preference'],
  };

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO events (
        id, name, organization, description, category, format,
        start_date, end_date, timezone, duration, expected_attendees,
        total_budget, currency, venue_name, venue_capacity, configuration_json,
        status, validation_status, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEMO_EVENT_ID,
      'Global Technology & AI Summit 2027',
      'Synapse Global Forum',
      'Two-day hybrid enterprise summit uniting 1,000 engineering leaders across AI Systems, Cloud Platforms, Cybersecurity, and Data Architecture.',
      'Artificial Intelligence',
      'Hybrid',
      day1,
      day2,
      'Asia/Kolkata',
      2,
      1000,
      1500000,
      'INR',
      'Bengaluru Convention Centre',
      1200,
      JSON.stringify(config),
      'Approved',
      'APPROVED',
      1,
      now,
      now
    );

    const tracks = [
      { id: 'trk_ai_ml', name: 'AI and Machine Learning', desc: 'Agentic orchestration, enterprise inference optimization, and evaluation pipelines.', cat: 'Artificial Intelligence', coord: 'Ananya Deshmukh', att: 320 },
      { id: 'trk_cloud', name: 'Cloud and DevOps', desc: 'Multi-region Kubernetes, FinOps, platform engineering, and edge telemetry.', cat: 'Cloud Architecture', coord: 'Rohan Kulkarni', att: 260 },
      { id: 'trk_cyber', name: 'Cybersecurity', desc: 'Zero-trust architectures, AI threat modeling, and sovereign compliance.', cat: 'Security', coord: 'Meera Iyer', att: 220 },
      { id: 'trk_data', name: 'Data Engineering', desc: 'Real-time lakehouse streaming, vector indexing, and governance.', cat: 'Data Systems', coord: 'Vikram Sethi', att: 200 },
    ];
    const insertTrack = db.prepare(`INSERT INTO tracks (id, event_id, name, description, category, coordinator, status, expected_attendees) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)`);
    for (const t of tracks) {
      insertTrack.run(t.id, DEMO_EVENT_ID, t.name, t.desc, t.cat, t.coord, t.att);
    }

    const rooms = [
      { id: 'rm_auditorium', name: 'Grand Auditorium A', type: 'Auditorium', cap: 1100, eq: ['4K Laser Projector', 'PA Sound System', 'Microphone', 'Hybrid Livestream', 'Recording Equipment'], acc: ['Wheelchair ramp', 'Hearing loop', 'Live captions'] },
      { id: 'rm_hall_b', name: 'Horizon Hall B', type: 'Conference Room', cap: 350, eq: ['Projector', 'Sound System', 'Microphone', 'Internet', 'Presentation Display'], acc: ['Step-free access', 'Reserved front seating'] },
      { id: 'rm_hall_c', name: 'Vertex Hall C', type: 'Conference Room', cap: 300, eq: ['Projector', 'Sound System', 'Microphone', 'Internet', 'Recording Equipment'], acc: ['Step-free access'] },
      { id: 'rm_hall_d', name: 'Nexus Hall D', type: 'Conference Room', cap: 260, eq: ['Projector', 'Sound System', 'Microphone', 'Video Conferencing', 'Internet'], acc: ['Step-free access'] },
      { id: 'rm_hall_e', name: 'Meridian Hall E', type: 'Conference Room', cap: 240, eq: ['Projector', 'Microphone', 'Sound System', 'Internet'], acc: ['Step-free access'] },
      { id: 'rm_lab_1', name: 'Quantum Lab 1', type: 'Workshop Room', cap: 80, eq: ['Projector', 'Whiteboard', 'Internet', 'Presentation Display', 'Power Strips'], acc: ['Step-free access', 'Adjustable desks'] },
      { id: 'rm_lab_2', name: 'Catalyst Lab 2', type: 'Workshop Room', cap: 80, eq: ['Projector', 'Whiteboard', 'Internet', 'Presentation Display', 'Power Strips'], acc: ['Step-free access'] },
      { id: 'rm_virtual_stage', name: 'Broadcast Virtual Hub', type: 'Virtual Stage', cap: 1000, eq: ['Video Conferencing', 'Recording Equipment', 'Internet', 'Sound System'], acc: ['Closed captions', 'Screen reader stream'] },
    ];
    const insertRoom = db.prepare(`INSERT INTO rooms (id, event_id, name, room_type, capacity, equipment_json, accessibility_json, availability_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const r of rooms) {
      insertRoom.run(
        r.id,
        DEMO_EVENT_ID,
        r.name,
        r.type,
        r.cap,
        JSON.stringify(r.eq),
        JSON.stringify(r.acc),
        JSON.stringify({ start_time: '08:00', end_time: '19:00', available_days: [day1, day2] })
      );
    }

    const speakerProfiles = [
      { id: 'spk_01', name: 'Dr. Kavita Rao', desig: 'VP of Applied AI', org: 'Indus Intelligence', role: 'Keynote', status: 'Confirmed', img: '/src/assets/images/speaker_portrait_one_1796792059722.jpg', exp: ['Multi-Agent Systems', 'LLM Governance'] },
      { id: 'spk_02', name: 'Marcus Chen', desig: 'SVP Cloud Architecture', org: 'Stratos Cloud', role: 'Keynote', status: 'Confirmed', img: '/src/assets/images/speaker_portrait_two_1796792061243.jpg', exp: ['Distributed Systems', 'Platform Engineering'] },
      { id: 'spk_03', name: 'Elena Rostova', desig: 'Chief Security Scientist', org: 'Aegis Cyber', role: 'Keynote', status: 'Confirmed', img: '/src/assets/images/speaker_portrait_three_1796792060971.jpg', exp: ['Zero Trust', 'AI Red Teaming'] },
      { id: 'spk_04', name: 'Arjun Mehta', desig: 'Chief Data Officer', org: 'Veda Analytics', role: 'Keynote', status: 'Invited', exp: ['Lakehouse Architecture', 'Streaming SQL'] },
      { id: 'spk_05', name: 'Priya Nair', desig: 'Principal ML Engineer', org: 'Kinetix AI', role: 'Guest', status: 'Confirmed', exp: ['Inference Optimization', 'Quantization'] },
      { id: 'spk_06', name: 'Daniel Okafor', desig: 'Staff SRE', org: 'GridScale', role: 'Guest', status: 'Pending', exp: ['Kubernetes', 'Chaos Engineering'] },
      { id: 'spk_07', name: 'Sana Mirza', desig: 'Director of Security', org: 'VaultCore', role: 'Guest', status: 'Confirmed', exp: ['Cloud IAM', 'Supply Chain Security'] },
      { id: 'spk_08', name: 'Nikhil Joshi', desig: 'Head of Data Platform', org: 'FinPulse', role: 'Guest', status: 'Pending', exp: ['Apache Iceberg', 'Flink'] },
      { id: 'spk_09', name: 'Hannah Lindqvist', desig: 'AI Safety Lead', org: 'Nordic Labs', role: 'Guest', status: 'Confirmed', exp: ['Evaluation Harnesses', 'Alignment'] },
      { id: 'spk_10', name: 'Rajeshwari Menon', desig: 'Distinguished Engineer', org: 'CloudBridge', role: 'Guest', status: 'Confirmed', exp: ['Service Mesh', 'eBPF'] },
      { id: 'spk_11', name: 'Tariq Al-Mansoor', desig: 'CISO', org: 'Crescent Bank', role: 'Guest', status: 'Invited', exp: ['Compliance', 'Zero Trust'] },
      { id: 'spk_12', name: 'Deepika Sharma', desig: 'Staff Data Scientist', org: 'BharatCart', role: 'Guest', status: 'Confirmed', exp: ['Vector Search', 'RAG Pipelines'] },
      { id: 'spk_13', name: 'Lucas Weber', desig: 'FinOps Principal', org: 'EuroCompute', role: 'Guest', status: 'Pending', exp: ['Cloud Economics', 'GPU Scheduling'] },
      { id: 'spk_14', name: 'Aisha Patel', desig: 'Security Architect', org: 'SentinelOps', role: 'Guest', status: 'Confirmed', exp: ['API Security', 'SOC Automation'] },
      { id: 'spk_15', name: 'Kenji Takahashi', desig: 'Engineering Fellow', org: 'Nippon Data', role: 'Guest', status: 'Confirmed', exp: ['Real-Time Telemetry', 'ClickHouse'] },
      { id: 'spk_16', name: 'Neha Kapoor', desig: 'AI Product Lead', org: 'PromptForge', role: 'Guest', status: 'Pending', exp: ['Multimodal Agents', 'UX'] },
      { id: 'spk_17', name: 'Samuel Boateng', desig: 'Cloud Infra Lead', org: 'Apex FinTech', role: 'Guest', status: 'Confirmed', exp: ['Multi-Region Failover', 'Terraform'] },
      { id: 'spk_18', name: 'Claire Dubois', desig: 'Head of Privacy', org: 'DataShield EU', role: 'Guest', status: 'Invited', exp: ['GDPR', 'Synthetic Data'] },
      { id: 'spk_19', name: 'Siddharth Verma', desig: 'VP Engineering', org: 'CoreStack', role: 'Panelist', status: 'Confirmed', exp: ['Enterprise AI Rollout'] },
      { id: 'spk_20', name: 'Maya Lin', desig: 'General Partner', org: 'Frontier Ventures', role: 'Panelist', status: 'Confirmed', exp: ['AI Infrastructure Economics'] },
      { id: 'spk_21', name: 'Vikramaditya Rao', desig: 'Chief Architect', org: 'Tata Digital Labs', role: 'Panelist', status: 'Pending', exp: ['Cloud Migration'] },
      { id: 'spk_22', name: 'Rachel Greenwald', desig: 'Threat Intel Director', org: 'CyberWatch', role: 'Panelist', status: 'Confirmed', exp: ['Ransomware Defense'] },
      { id: 'spk_23', name: 'Farhan Siddiqui', desig: 'Principal Data Architect', org: 'StreamFlow', role: 'Panelist', status: 'Confirmed', exp: ['Event-Driven Architecture'] },
      { id: 'spk_24', name: 'Anjali Krishnan', desig: 'Director of DevRel', org: 'OpenStack India', role: 'Panelist', status: 'Invited', exp: ['Open Source Governance'] },
      { id: 'spk_25', name: 'Aditya Bansal', desig: 'Lead AI Instructor', org: 'AgentCraft Academy', role: 'Workshop Instructor', status: 'Confirmed', exp: ['LangGraph', 'Structured Outputs'] },
      { id: 'spk_26', name: 'Sophia Alvarez', desig: 'Kubernetes Maintainer', org: 'CloudNative Co', role: 'Workshop Instructor', status: 'Confirmed', exp: ['GitOps', 'ArgoCD'] },
      { id: 'spk_27', name: 'Devendra Chauhan', desig: 'Offensive Security Lead', org: 'RedVector', role: 'Workshop Instructor', status: 'Confirmed', exp: ['Kubernetes Security', 'AppSec'] },
      { id: 'spk_28', name: 'Lina Kowalski', desig: 'Streaming Data Lead', org: 'KafkaScale', role: 'Workshop Instructor', status: 'Pending', exp: ['Apache Flink', 'CDC'] },
      { id: 'spk_29', name: 'Harish Subramanian', desig: 'MLOps Architect', org: 'ModelOps Inc', role: 'Workshop Instructor', status: 'Confirmed', exp: ['vLLM', 'GPU Clusters'] },
      { id: 'spk_30', name: 'Zoya Khan', desig: 'Data Governance Lead', org: 'MeshWorks', role: 'Workshop Instructor', status: 'Confirmed', exp: ['Data Contracts', 'Lineage'] },
    ];

    const insertSpeaker = db.prepare(`
      INSERT INTO speakers (
        id, event_id, name, designation, organization, biography, email,
        profile_image_url, role_type, expertise_json, availability_json,
        preferred_duration, travel_requirements, accommodation_requirements, confirmation_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of speakerProfiles) {
      insertSpeaker.run(
        s.id,
        DEMO_EVENT_ID,
        s.name,
        s.desig,
        s.org,
        `${s.name} serves as ${s.desig} at ${s.org}, leading initiatives in ${s.exp.join(' and ')}.`,
        `${s.name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.org`,
        s.img ?? null,
        s.role,
        JSON.stringify(s.exp),
        JSON.stringify({ days: [day1, day2], start_time: '09:00', end_time: '18:00' }),
        s.role === 'Workshop Instructor' ? 90 : 45,
        s.role === 'Keynote' ? 'Business class airfare + airport transfer' : 'Standard domestic travel',
        s.role === 'Keynote' ? '2 nights Executive Suite' : '1 night Partner Hotel',
        s.status
      );
    }

    // 40 realistic conflict-free sessions across Day 1 and Day 2 (4 parallel tracks + keynotes + breaks + workshops)
    const sessionsData: Array<[string, string | null, string | null, string | null, string, string, string, string, string, number]> = [
      // Day 1 Morning Shared
      ['ses_01', null, null, 'rm_auditorium', 'Delegate Check-in & Badge Pickup', 'Registration desks open across Main Concourse and Virtual Lobby.', 'Registration', `${day1}T08:30:00`, `${day1}T09:15:00`, 950],
      ['ses_02', 'trk_ai_ml', 'spk_01', 'rm_auditorium', 'Opening Keynote: Autonomous Enterprise Agents in Production', 'Keynote examining multi-agent verification loops and deterministic guardrails.', 'Opening Keynote', `${day1}T09:15:00`, `${day1}T10:15:00`, 920],
      ['ses_03', 'trk_cloud', 'spk_02', 'rm_auditorium', 'Keynote: Sub-Second Global Infrastructure at Scale', 'Designing active-active regional topologies for enterprise AI workloads.', 'Opening Keynote', `${day1}T10:15:00`, `${day1}T11:00:00`, 880],
      ['ses_04', null, null, 'rm_virtual_stage', 'Morning Refreshments & Sponsor Showcase', 'Coffee break and virtual networking lounges.', 'Break', `${day1}T11:00:00`, `${day1}T11:30:00`, 600],

      // Day 1 Block 1 (11:30 - 12:15) - 4 Tracks parallel
      ['ses_05', 'trk_ai_ml', 'spk_05', 'rm_hall_b', 'Speculative Decoding & Low-Latency LLM Serving', 'Production benchmarks for quantized enterprise inference.', 'Technical Talk', `${day1}T11:30:00`, `${day1}T12:15:00`, 290],
      ['ses_06', 'trk_cloud', 'spk_06', 'rm_hall_c', 'Autonomous SRE Runbooks on Kubernetes', 'Automated blast-radius containment in multi-tenant clusters.', 'Technical Talk', `${day1}T11:30:00`, `${day1}T12:15:00`, 240],
      ['ses_07', 'trk_cyber', 'spk_07', 'rm_hall_d', 'Zero-Trust Identity for Autonomous Service Agents', 'Short-lived cryptographic credentials across microservices.', 'Technical Talk', `${day1}T11:30:00`, `${day1}T12:15:00`, 210],
      ['ses_08', 'trk_data', 'spk_08', 'rm_hall_e', 'Unified Streaming Lakehouse with Apache Iceberg', 'Zero-copy ingestion patterns for real-time analytics.', 'Technical Talk', `${day1}T11:30:00`, `${day1}T12:15:00`, 190],

      // Day 1 Block 2 (12:30 - 13:15) - 4 Tracks parallel
      ['ses_09', 'trk_ai_ml', 'spk_09', 'rm_hall_b', 'Continuous Evaluation Harnesses for Multi-Agent Workflows', 'Preventing silent regressions in agentic pipelines.', 'Technical Talk', `${day1}T12:30:00`, `${day1}T13:15:00`, 280],
      ['ses_10', 'trk_cloud', 'spk_10', 'rm_hall_c', 'eBPF Observability Without Sidecar Overhead', 'Kernel-level network and latency telemetry at scale.', 'Technical Talk', `${day1}T12:30:00`, `${day1}T13:15:00`, 250],
      ['ses_11', 'trk_cyber', 'spk_11', 'rm_hall_d', 'Sovereign Cloud Compliance & Key Residency', 'Architecting audit-ready encryption across jurisdictions.', 'Technical Talk', `${day1}T12:30:00`, `${day1}T13:15:00`, 200],
      ['ses_12', 'trk_data', 'spk_12', 'rm_hall_e', 'Hybrid Vector + Lexical Retrieval at 100M Scale', 'Precision ranking strategies for enterprise knowledge bases.', 'Technical Talk', `${day1}T12:30:00`, `${day1}T13:15:00`, 215],

      // Day 1 Lunch (13:15 - 14:15)
      ['ses_13', null, null, 'rm_virtual_stage', 'Executive Networking Lunch & Roundtable Tables', 'Catered lunch with curated Birds-of-a-Feather tables.', 'Meal', `${day1}T13:15:00`, `${day1}T14:15:00`, 950],

      // Day 1 Block 3 (14:15 - 15:00)
      ['ses_14', 'trk_ai_ml', 'spk_19', 'rm_hall_b', 'Panel: Enterprise AI Governance & ROI Metrics', 'CIOs and VPs debate production governance frameworks.', 'Panel Discussion', `${day1}T14:15:00`, `${day1}T15:00:00`, 310],
      ['ses_15', 'trk_cloud', 'spk_13', 'rm_hall_c', 'GPU Cluster FinOps & Spot Capacity Orchestration', 'Cutting inference compute spend by 42% using dynamic scheduling.', 'Technical Talk', `${day1}T14:15:00`, `${day1}T15:00:00`, 235],
      ['ses_16', 'trk_cyber', 'spk_14', 'rm_hall_d', 'Automating Tier-2 SOC Triage Safely', 'Deterministic playbooks paired with analyst approval gates.', 'Technical Talk', `${day1}T14:15:00`, `${day1}T15:00:00`, 205],
      ['ses_17', 'trk_data', 'spk_15', 'rm_hall_e', 'Sub-Millisecond Analytics with Columnar Engines', 'Optimizing ingestion pipelines for high-cardinality telemetry.', 'Technical Talk', `${day1}T14:15:00`, `${day1}T15:00:00`, 195],

      // Day 1 Block 4 (15:15 - 16:00)
      ['ses_18', 'trk_ai_ml', 'spk_16', 'rm_hall_b', 'Human-in-the-Loop UX for Agentic Software', 'Designing transparent correction loops and approval drawers.', 'Technical Talk', `${day1}T15:15:00`, `${day1}T16:00:00`, 270],
      ['ses_19', 'trk_cloud', 'spk_17', 'rm_hall_c', 'Zero-Downtime Database Failover Across Regions', 'Practical lessons from financial ledger migrations.', 'Technical Talk', `${day1}T15:15:00`, `${day1}T16:00:00`, 245],
      ['ses_20', 'trk_cyber', 'spk_22', 'rm_hall_d', 'Fireside Chat: Defending Against Automated Supply-Chain Attacks', 'Live lessons from recent ecosystem incident responses.', 'Fireside Chat', `${day1}T15:15:00`, `${day1}T16:00:00`, 220],
      ['ses_21', 'trk_data', 'spk_18', 'rm_hall_e', 'Privacy-Preserving Synthetic Data Pipelines', 'Differential privacy guarantees for regulated datasets.', 'Technical Talk', `${day1}T15:15:00`, `${day1}T16:00:00`, 185],

      // Day 1 Late Afternoon & Reception
      ['ses_22', 'trk_ai_ml', 'spk_20', 'rm_auditorium', 'Executive Panel: Building Resilient AI Platform Teams', 'Capital allocation, talent readiness, and vendor lock-in avoidance.', 'Panel Discussion', `${day1}T16:15:00`, `${day1}T17:00:00`, 680],
      ['ses_23', null, null, 'rm_virtual_stage', 'Day 1 Evening Mixer & Lightning Demos', 'Hosted networking reception across exhibition concourse.', 'Networking', `${day1}T17:15:00`, `${day1}T18:15:00`, 720],

      // Day 2 Morning
      ['ses_24', 'trk_cyber', 'spk_03', 'rm_auditorium', 'Day 2 Keynote: Adversarial Robustness in Autonomous Infrastructure', 'Securing model pipelines, tool-use sandboxes, and API boundaries.', 'Opening Keynote', `${day2}T09:15:00`, `${day2}T10:15:00`, 900],
      ['ses_25', null, null, 'rm_virtual_stage', 'Day 2 Morning Coffee & Speaker Meet-Up', 'Networking break before parallel sessions.', 'Break', `${day2}T10:15:00`, `${day2}T10:45:00`, 550],

      // Day 2 Block 1 (10:45 - 11:30)
      ['ses_26', 'trk_ai_ml', 'spk_01', 'rm_hall_b', 'Multi-Agent Verification & Conflict Resolution Patterns', 'Deep dive into Mastermind-Workhorse-Auditor topologies.', 'Technical Talk', `${day2}T10:45:00`, `${day2}T11:30:00`, 330],
      ['ses_27', 'trk_cloud', 'spk_21', 'rm_hall_c', 'Platform Golden Paths for 2,000+ Developers', 'Self-service developer portals with policy-as-code.', 'Panel Discussion', `${day2}T10:45:00`, `${day2}T11:30:00`, 260],
      ['ses_28', 'trk_cyber', 'spk_07', 'rm_hall_d', 'Runtime Policy Enforcement with Open Policy Agent', 'Preventing misconfigurations before production deployment.', 'Technical Talk', `${day2}T10:45:00`, `${day2}T11:30:00`, 210],
      ['ses_29', 'trk_data', 'spk_23', 'rm_hall_e', 'Event-Driven Mesh Architecture at Enterprise Scale', 'Panel on schema evolution and backward compatibility.', 'Panel Discussion', `${day2}T10:45:00`, `${day2}T11:30:00`, 195],

      // Day 2 Block 2 (11:45 - 12:30)
      ['ses_30', 'trk_ai_ml', 'spk_05', 'rm_hall_b', 'Structured Output Reliability with Schema Validators', 'Eliminating malformed JSON in enterprise LLM integrations.', 'Technical Talk', `${day2}T11:45:00`, `${day2}T12:30:00`, 300],
      ['ses_31', 'trk_cloud', 'spk_24', 'rm_hall_c', 'Open Source Governance in Enterprise Infrastructure', 'Sustaining critical dependencies and contributor workflows.', 'Fireside Chat', `${day2}T11:45:00`, `${day2}T12:30:00`, 230],
      ['ses_32', 'trk_cyber', 'spk_14', 'rm_hall_d', 'API Threat Modeling & Rate-Limiting Topologies', 'Protecting multi-tenant control planes under burst loads.', 'Technical Talk', `${day2}T11:45:00`, `${day2}T12:30:00`, 215],
      ['ses_33', 'trk_data', 'spk_08', 'rm_hall_e', 'Incremental Materialized Views for Live Dashboards', 'Reducing warehouse compute costs during peak traffic.', 'Technical Talk', `${day2}T11:45:00`, `${day2}T12:30:00`, 200],

      // Day 2 Lunch (12:30 - 13:30)
      ['ses_34', null, null, 'rm_virtual_stage', 'Day 2 Networking Lunch & Career Connect', 'Catered lunch and community lounge.', 'Meal', `${day2}T12:30:00`, `${day2}T13:30:00`, 900],

      // Day 2 Afternoon Blocks
      ['ses_35', 'trk_ai_ml', 'spk_09', 'rm_hall_b', 'Red-Teaming Multi-Agent Tool Permissions', 'Practical boundary testing for production AI deployments.', 'Technical Talk', `${day2}T13:30:00`, `${day2}T14:15:00`, 285],
      ['ses_36', 'trk_cloud', 'spk_10', 'rm_hall_c', 'Serverless Containers vs Dedicated Node Pools', 'Latency and cost modeling across hybrid workloads.', 'Technical Talk', `${day2}T13:30:00`, `${day2}T14:15:00`, 250],
      ['ses_37', 'trk_cyber', 'spk_11', 'rm_hall_d', 'Post-Quantum Cryptography Migration Readiness', 'Inventories, hybrid certificates, and phased rollouts.', 'Q&A', `${day2}T13:30:00`, `${day2}T14:15:00`, 205],
      ['ses_38', 'trk_data', 'spk_12', 'rm_hall_e', 'Semantic Caching Layers for Enterprise Search', 'Cutting embedding and retrieval latency by 65%.', 'Technical Talk', `${day2}T13:30:00`, `${day2}T14:15:00`, 210],

      // Day 2 Closing Keynote & Wrap-up
      ['ses_39', 'trk_data', 'spk_04', 'rm_auditorium', 'Closing Keynote: The Converged Autonomous Data & AI Stack', 'Unified vision for deterministic enterprise operations in 2027 and beyond.', 'Closing Keynote', `${day2}T16:00:00`, `${day2}T17:00:00`, 920],
      ['ses_40', null, null, 'rm_auditorium', 'Summit Wrap-Up, Awards & Closing Networking', 'Closing remarks and certificate distribution.', 'Networking', `${day2}T17:00:00`, `${day2}T17:45:00`, 780],
    ];

    const insertSession = db.prepare(`
      INSERT INTO sessions (
        id, event_id, track_id, speaker_id, room_id, title, description,
        session_type, start_time, end_time, expected_attendees, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')
    `);
    for (const row of sessionsData) {
      insertSession.run(row[0], DEMO_EVENT_ID, row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[9]);
    }

    // 6 Workshops in Quantum Lab 1 & Catalyst Lab 2 (conflict-free with sessions and each other)
    const workshops = [
      ['wsh_01', 'Building Verified Multi-Agent Planners with Zod', 'Hands-on lab implementing deterministic validation loops around LLM outputs.', 'Multi-Agent Systems', 'spk_25', 'rm_lab_1', 'trk_ai_ml', `${day1}T11:30:00`, `${day1}T13:00:00`, 75, 68, 'Laptop with Node.js 20+', 'Basic TypeScript'],
      ['wsh_02', 'GitOps & Multi-Cluster ArgoCD at Scale', 'Deploy resilient Kubernetes fleets with automated drift remediation.', 'Cloud Native', 'spk_26', 'rm_lab_2', 'trk_cloud', `${day1}T11:30:00`, `${day1}T13:00:00`, 75, 62, 'Laptop + kubectl CLI', 'Kubernetes basics'],
      ['wsh_03', 'Kubernetes Threat Modeling & Runtime Hardening', 'Practical workshop on pod security, RBAC auditing, and Falco alerts.', 'Cloud Security', 'spk_27', 'rm_lab_1', 'trk_cyber', `${day1}T14:30:00`, `${day1}T16:00:00`, 70, 64, 'Docker Desktop', 'Container familiarity'],
      ['wsh_04', 'Real-Time CDC Pipelines with Apache Flink', 'Build low-latency streaming joins and stateful aggregations.', 'Streaming Data', 'spk_28', 'rm_lab_2', 'trk_data', `${day1}T14:30:00`, `${day1}T16:00:00`, 70, 55, 'Laptop with 16GB RAM', 'SQL proficiency'],
      ['wsh_05', 'High-Throughput vLLM Serving on Multi-GPU Nodes', 'Benchmarking tensor parallelism, KV-cache tuning, and batching.', 'MLOps', 'spk_29', 'rm_lab_1', 'trk_ai_ml', `${day2}T10:45:00`, `${day2}T12:15:00`, 75, 72, 'SSH client', 'Python & PyTorch'],
      ['wsh_06', 'Implementing Data Contracts & Automated Lineage', 'Prevent breaking schema changes across producer-consumer teams.', 'Data Governance', 'spk_30', 'rm_lab_2', 'trk_data', `${day2}T13:45:00`, `${day2}T15:15:00`, 75, 58, 'Laptop', 'Data modeling basics'],
    ];
    const insertWorkshop = db.prepare(`
      INSERT INTO workshops (
        id, event_id, title, description, topic, instructor_id, room_id, track_id,
        start_time, end_time, capacity, registered_count, required_materials, prerequisites
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const w of workshops) {
      insertWorkshop.run(w[0], DEMO_EVENT_ID, w[1], w[2], w[3], w[4], w[5], w[6], w[7], w[8], w[9], w[10], w[11], w[12]);
    }

    // Registration Categories (total capacity 1100 <= 1200 venue capacity)
    const regCats = [
      ['reg_gen', 'General', 650, 584, 80],
      ['reg_vip', 'VIP', 120, 108, 20],
      ['reg_stu', 'Student', 130, 126, 40],
      ['reg_spk', 'Speaker', 40, 30, 5],
      ['reg_spn', 'Sponsor', 60, 48, 10],
      ['reg_med', 'Media', 30, 22, 10],
      ['reg_stf', 'Staff', 70, 64, 10],
    ];
    const insertRegCat = db.prepare(`INSERT INTO registration_categories (id, event_id, category_name, capacity, registered_count, waitlist_limit) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const rc of regCats) {
      insertRegCat.run(rc[0], DEMO_EVENT_ID, rc[1], rc[2], rc[3], rc[4]);
    }

    // Sample Demo Attendees (marked is_demo = 1)
    const demoAttendees = [
      ['att_01', 'Aarav Singhania', 'aarav.s@demo.conferencepilot.ai', 'VIP', 'Confirmed', 'Checked In', 'Executive All-Access'],
      ['att_02', 'Meenakshi Iyer', 'meenakshi.i@demo.conferencepilot.ai', 'General', 'Confirmed', 'Checked In', 'Standard 2-Day Pass'],
      ['att_03', 'Rohan Deshpande', 'rohan.d@demo.conferencepilot.ai', 'Student', 'Confirmed', 'Not Checked In', 'Academic Pass'],
      ['att_04', 'Nandini Verma', 'nandini.v@demo.conferencepilot.ai', 'Sponsor', 'Confirmed', 'Checked In', 'Partner Exhibitor'],
      ['att_05', 'Kabir Malhotra', 'kabir.m@demo.conferencepilot.ai', 'General', 'Waitlisted', 'Not Checked In', 'Standard 2-Day Pass'],
      ['att_06', 'Tanya Chatterjee', 'tanya.c@demo.conferencepilot.ai', 'Media', 'Confirmed', 'Checked In', 'Press Credential'],
      ['att_07', 'Siddhant Kulkarni', 'siddhant.k@demo.conferencepilot.ai', 'VIP', 'Confirmed', 'Not Checked In', 'Executive All-Access'],
      ['att_08', 'Pooja Nair', 'pooja.n@demo.conferencepilot.ai', 'General', 'Confirmed', 'Not Checked In', 'Hybrid Virtual Pass'],
      ['att_09', 'Ishaan Gupta', 'ishaan.g@demo.conferencepilot.ai', 'Staff', 'Confirmed', 'Checked In', 'Operations Crew'],
      ['att_10', 'Divya Krishnan', 'divya.k@demo.conferencepilot.ai', 'Student', 'Waitlisted', 'Not Checked In', 'Academic Pass'],
    ];
    const insertAttendee = db.prepare(`INSERT INTO attendees (id, event_id, name, email, category, registration_status, check_in_status, ticket_type, is_demo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
    for (const a of demoAttendees) {
      insertAttendee.run(a[0], DEMO_EVENT_ID, a[1], a[2], a[3], a[4], a[5], a[6], now);
    }

    // Budget Allocations totaling ₹14,60,000 of ₹15,00,000 (₹40,000 remaining unallocated + ₹1,10,000 contingency reserve)
    const budgets: Array<[string, string, string, number, number, string]> = [
      ['bdg_01', 'Venue Rental', 'Venue', 320000, 320000, 'Two-day rental for Grand Auditorium, 4 conference halls, 2 labs, and dining concourse'],
      ['bdg_02', 'Catering & Beverages', 'Catering', 290000, 145000, 'Lunch, coffee breaks, and Day 1 networking mixer for 1,000 attendees'],
      ['bdg_03', 'Audio/Video & Livestream', 'Technical operations', 180000, 95000, '4K stage LED wall, hybrid broadcast encoders, and hall PA equipment'],
      ['bdg_04', 'Speaker Travel & Honorariums', 'Speakers', 175000, 82000, 'Keynote flights, local transfers, and speaker honorariums'],
      ['bdg_05', 'Accommodation', 'Accommodation', 120000, 60000, 'Partner hotel room blocks for outstation keynote and guest speakers'],
      ['bdg_06', 'Marketing & Outreach', 'Marketing', 95000, 68000, 'Digital campaigns, developer community outreach, and sponsor collateral'],
      ['bdg_07', 'Workshop Materials & Labs', 'Workshops', 55000, 22000, 'Cloud sandbox credits, printed lab guides, and workshop power strips'],
      ['bdg_08', 'Printing & Merchandise', 'Marketing', 50000, 25000, 'Lanyards, badges, directional signage, and speaker kits'],
      ['bdg_09', 'Staff, Volunteers & Security', 'Volunteers', 45000, 15000, 'Event crew stipends, floor coordinators, and medical standby'],
      ['bdg_10', 'Internet & Power Backup', 'Technical operations', 30000, 30000, 'Redundant 10Gbps fiber uplink and DG backup coverage'],
      ['bdg_11', 'Contingency Reserve', 'Finance', 100000, 0, 'Protected 6.7% emergency reserve for last-minute speaker or room adjustments'],
    ];
    const insertBudget = db.prepare(`INSERT INTO budget_allocations (id, event_id, category, department, estimated_amount, actual_amount, description) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const b of budgets) {
      insertBudget.run(b[0], DEMO_EVENT_ID, b[1], b[2], b[3], b[4], b[5]);
    }

    const expenses = [
      ['exp_01', 'Venue Rental', 320000, 'Venue advance and hall booking settlement', '2026-12-01'],
      ['exp_02', 'Catering & Beverages', 145000, '50% catering deposit for Day 1 & Day 2 meals', '2026-12-04'],
      ['exp_03', 'Audio/Video & Livestream', 95000, 'Hybrid broadcast production deposit', '2026-12-05'],
      ['exp_04', 'Speaker Travel & Honorariums', 82000, 'Keynote airfare bookings', '2026-12-06'],
    ];
    const insertExpense = db.prepare(`INSERT INTO expenses (id, event_id, category, amount, description, expense_date) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const e of expenses) {
      insertExpense.run(e[0], DEMO_EVENT_ID, e[1], e[2], e[3], e[4]);
    }

    // Tasks across departments
    const tasks = [
      ['tsk_01', 'Finalize Auditorium AV Rig & Livestream Test', 'Verify dual redundant 10Gbps uplink and hybrid encoder sync.', 'Technical operations', 'AV Lead', 'Critical', 'In Progress', '2027-03-10', '[]'],
      ['tsk_02', 'Collect Remaining Speaker Slide Decks', 'Follow up with 8 pending guest speakers for final presentations.', 'Speakers', 'Speaker Coordinator', 'High', 'In Progress', '2027-03-05', '["tsk_01"]'],
      ['tsk_03', 'Confirm Dietary Counts for 1,000 Delegates', 'Lock vegetarian, vegan, and allergen meal counts with catering.', 'Catering', 'Catering Lead', 'High', 'Not Started', '2027-03-12', '[]'],
      ['tsk_04', 'Setup QR Self-Check-In Kiosks', 'Configure 8 badge printing kiosks in Main Concourse.', 'Registration', 'Registration Lead', 'Critical', 'Completed', '2027-03-01', '[]'],
      ['tsk_05', 'Provision Cloud Sandbox Accounts for Workshops', 'Pre-warm Kubernetes and vLLM environments for 6 hands-on labs.', 'Workshops', 'Workshop Director', 'High', 'In Progress', '2027-03-14', '[]'],
      ['tsk_06', 'Publish Wayfinding Signage & Accessibility Maps', 'Print tactile and high-contrast hall maps for all 8 rooms.', 'Venue', 'Venue Manager', 'Medium', 'Completed', '2027-02-28', '[]'],
      ['tsk_07', 'Assign 40 Floor Volunteers Across Tracks', 'Schedule registration, mic-runner, and VIP escort shifts.', 'Volunteers', 'Volunteer Lead', 'Medium', 'In Progress', '2027-03-11', '["tsk_04"]'],
      ['tsk_08', 'Confirm Keynote Airport Transfers & Hotel Check-in', 'Coordinate chauffeur pickups for 4 keynote speakers.', 'Transportation', 'Logistics Lead', 'High', 'Completed', '2027-03-08', '[]'],
    ];
    const insertTask = db.prepare(`INSERT INTO tasks (id, event_id, title, description, department, assigned_role, priority, status, due_date, dependencies_json, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')`);
    for (const tk of tasks) {
      insertTask.run(tk[0], DEMO_EVENT_ID, tk[1], tk[2], tk[3], tk[4], tk[5], tk[6], tk[7], tk[8]);
    }

    // Risks (showing 2 resolved from correction cycle + 2 open advisory warnings)
    const risks = [
      ['rsk_01', 'Speaker', 'Critical', 'Resolved: Speaker Priya Nair had overlapping Day 1 morning session', 'Initial draft scheduled spk_05 in AI Track at 11:30 and Workshop Lab at 11:30.', 'ses_05', 'Moved workshop assignment to separate instructor Aditya Bansal.', 'workhorse', 'Resolved'],
      ['rsk_02', 'Room', 'High', 'Resolved: Horizon Hall B capacity exceeded by Opening Keynote', 'Opening Keynote expected 920 attendees in a 350-seat hall.', 'ses_02', 'Reallocated Opening Keynote to Grand Auditorium A (1,100 seats).', 'workhorse', 'Resolved'],
      ['rsk_03', 'Speaker', 'Medium', '9 speakers remain in Invited or Pending confirmation status', 'Arjun Mehta (Closing Keynote) is still marked Invited; requires confirmation before agenda freeze.', 'spk_04', 'Follow up with Arjun Mehta and confirm backup keynote availability.', 'mastermind', 'Open'],
      ['rsk_04', 'Capacity', 'Low', 'Student pass waitlist approaching threshold (126 / 130 filled)', 'High student demand may fill remaining 4 seats within 48 hours.', 'reg_stu', 'Monitor student tier and consider reallocating 15 unused sponsor seats.', 'workhorse', 'Acknowledged'],
    ];
    const insertRisk = db.prepare(`INSERT INTO risks (id, event_id, category, severity, description, explanation, affected_resource, recommended_action, responsible_agent, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const rk of risks) {
      insertRisk.run(rk[0], DEMO_EVENT_ID, rk[1], rk[2], rk[3], rk[4], rk[5], rk[6], rk[7], rk[8], now);
    }

    // Agents & collaboration logs
    const agentRows = [
      ['agt_mm', 'mastermind', 'Completed', 'Strategy, 4 tracks, and 15-department milestones finalized'],
      ['agt_wh', 'workhorse', 'Completed', '40 sessions, 6 workshops, 8 rooms, and ₹14,60,000 budget allocated'],
      ['agt_da', 'devils_advocate', 'Completed', 'Independent audit passed after Cycle 2 corrections'],
    ];
    const insertAgent = db.prepare(`INSERT INTO agents (id, event_id, agent_type, status, current_task, started_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const ag of agentRows) {
      insertAgent.run(ag[0], DEMO_EVENT_ID, ag[1], ag[2], ag[3], now, now);
    }

    const runs = [
      ['run_01', 'agt_mm', 1, '{"event":"Global Technology & AI Summit 2027"}', '{"tracks":4,"tasksCreated":8,"strategy":"Multi-track hybrid blueprint"}', 'Completed'],
      ['run_02', 'agt_wh', 1, '{"instruction":"Generate 40 sessions and 6 workshops"}', '{"sessions":40,"workshops":6,"budgetAllocated":1460000}', 'Completed'],
      ['run_03', 'agt_da', 1, '{"audit":"Cycle 1 schedule & capacity audit"}', '{"decision":"REJECTED_NEEDS_REVISION","issuesFound":2}', 'Completed'],
      ['run_04', 'agt_wh', 2, '{"fix":"Resolve spk_05 overlap and ses_02 room capacity"}', '{"sessionsUpdated":["ses_02","wsh_01"]}', 'Completed'],
      ['run_05', 'agt_da', 2, '{"audit":"Cycle 2 revalidation"}', '{"decision":"APPROVED","criticalConflicts":0}', 'Completed'],
    ];
    const insertRun = db.prepare(`INSERT INTO agent_runs (id, event_id, agent_id, run_number, input_json, output_json, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`);
    for (const rn of runs) {
      insertRun.run(rn[0], DEMO_EVENT_ID, rn[1], rn[2], rn[3], rn[4], rn[5], now);
    }

    const messages = [
      ['msg_01', 'mastermind', 'workhorse', 'DELEGATION', { summary: 'Structured 4 parallel tracks across 2 days for 1,000 attendees.', details: 'Allocate Grand Auditorium A for keynotes, 4 conference halls for parallel tracks, and 2 labs for 6 workshops within ₹15,00,000.', cycle: 1, executionMode: 'demo' }],
      ['msg_02', 'workhorse', 'devils_advocate', 'EXECUTION', { summary: 'Drafted 40 sessions, 6 workshops, 30 speaker slots, and ₹14,60,000 budget.', details: 'Submitted full conference blueprint for independent conflict and capacity verification.', cycle: 1, executionMode: 'demo' }],
      ['msg_03', 'devils_advocate', 'workhorse', 'AUDIT_REJECT', { summary: 'Rejected Cycle 1: Found 1 speaker overlap (spk_05) and 1 room capacity overflow (ses_02).', details: 'Opening Keynote (920 attendees) cannot fit in Horizon Hall B (350 seats); Priya Nair double-booked at 11:30.', cycle: 1, affectedIds: ['ses_02', 'wsh_01'], executionMode: 'demo' }],
      ['msg_04', 'workhorse', 'devils_advocate', 'CORRECTION', { summary: 'Corrected Cycle 2: Moved Opening Keynote to Grand Auditorium A and reassigned Workshop 1.', details: 'ses_02 assigned to rm_auditorium (1,100 cap); wsh_01 assigned to Aditya Bansal (spk_25).', cycle: 2, affectedIds: ['ses_02', 'wsh_01'], executionMode: 'demo' }],
      ['msg_05', 'devils_advocate', 'orchestrator', 'AUDIT_PASS', { summary: 'Revalidated Cycle 2: Zero hard speaker, room, or budget conflicts detected. Plan APPROVED.', details: 'Advisory note: 9 speakers remain Pending/Invited for manual organizer confirmation.', cycle: 2, executionMode: 'demo' }],
    ];
    const insertMsg = db.prepare(`INSERT INTO agent_messages (id, event_id, sender_agent, receiver_agent, message_type, message_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const m of messages) {
      insertMsg.run(m[0], DEMO_EVENT_ID, m[1], m[2], m[3], JSON.stringify(m[4]), now);
    }

    db.prepare(`
      INSERT INTO revisions (
        id, event_id, revision_number, changed_section, previous_value_json,
        new_value_json, reason, responsible_agent, validation_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'rev_01',
      DEMO_EVENT_ID,
      1,
      'Schedule & Room Allocation',
      JSON.stringify({ ses_02_room: 'Horizon Hall B (350)', wsh_01_instructor: 'Priya Nair' }),
      JSON.stringify({ ses_02_room: 'Grand Auditorium A (1,100)', wsh_01_instructor: 'Aditya Bansal' }),
      'Resolved Cycle 1 Devil\'s Advocate audit rejection for speaker overlap and keynote capacity.',
      'workhorse',
      'APPROVED',
      now
    );
  });

  tx();
}
