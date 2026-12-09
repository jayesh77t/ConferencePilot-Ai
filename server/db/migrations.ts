import type Database from 'better-sqlite3';

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      organization TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      format TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      timezone TEXT NOT NULL,
      duration INTEGER NOT NULL,
      expected_attendees INTEGER NOT NULL,
      total_budget REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      venue_name TEXT NOT NULL,
      venue_capacity INTEGER NOT NULL,
      configuration_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      validation_status TEXT NOT NULL DEFAULT 'PENDING',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      agent_type TEXT NOT NULL,
      status TEXT NOT NULL,
      current_task TEXT NOT NULL,
      started_at TEXT,
      completed_at TEXT,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      run_number INTEGER NOT NULL,
      input_json TEXT NOT NULL,
      output_json TEXT NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_messages (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      sender_agent TEXT NOT NULL,
      receiver_agent TEXT NOT NULL,
      message_type TEXT NOT NULL,
      message_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      coordinator TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      expected_attendees INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS speakers (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      name TEXT NOT NULL,
      designation TEXT NOT NULL,
      organization TEXT NOT NULL,
      biography TEXT NOT NULL,
      email TEXT NOT NULL,
      profile_image_url TEXT,
      role_type TEXT NOT NULL DEFAULT 'Guest',
      expertise_json TEXT NOT NULL,
      availability_json TEXT NOT NULL,
      preferred_duration INTEGER NOT NULL DEFAULT 45,
      travel_requirements TEXT NOT NULL DEFAULT '',
      accommodation_requirements TEXT NOT NULL DEFAULT '',
      confirmation_status TEXT NOT NULL DEFAULT 'Invited',
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      name TEXT NOT NULL,
      room_type TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      equipment_json TEXT NOT NULL,
      accessibility_json TEXT NOT NULL,
      availability_json TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      track_id TEXT,
      speaker_id TEXT,
      room_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      session_type TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      expected_attendees INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Scheduled',
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE SET NULL,
      FOREIGN KEY (speaker_id) REFERENCES speakers(id) ON DELETE SET NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS workshops (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      instructor_id TEXT,
      room_id TEXT,
      track_id TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      registered_count INTEGER NOT NULL DEFAULT 0,
      required_materials TEXT NOT NULL DEFAULT '',
      prerequisites TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (instructor_id) REFERENCES speakers(id) ON DELETE SET NULL,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS attendees (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      category TEXT NOT NULL,
      registration_status TEXT NOT NULL,
      check_in_status TEXT NOT NULL,
      ticket_type TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS registration_categories (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      registered_count INTEGER NOT NULL DEFAULT 0,
      waitlist_limit INTEGER NOT NULL DEFAULT 50,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budget_allocations (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      category TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Finance',
      estimated_amount REAL NOT NULL,
      actual_amount REAL NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      department TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      due_date TEXT NOT NULL,
      dependencies_json TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS risks (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      description TEXT NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      affected_resource TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      responsible_agent TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      revision_number INTEGER NOT NULL,
      changed_section TEXT NOT NULL,
      previous_value_json TEXT NOT NULL,
      new_value_json TEXT NOT NULL,
      reason TEXT NOT NULL,
      responsible_agent TEXT NOT NULL DEFAULT 'orchestrator',
      validation_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_missions (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      objective TEXT NOT NULL,
      problem_identified TEXT NOT NULL,
      complexity TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_used TEXT NOT NULL DEFAULT 'demo',
      plan_json TEXT NOT NULL,
      timeline_json TEXT NOT NULL,
      completion_report TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tool_executions (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      agent_type TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      args_json TEXT NOT NULL,
      result_json TEXT NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      rows_affected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (mission_id) REFERENCES agent_missions(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_approvals (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      agent_type TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      args_json TEXT NOT NULL,
      impact_summary TEXT NOT NULL,
      risk_assessment TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      decision_note TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (mission_id) REFERENCES agent_missions(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_event ON tracks(event_id);
    CREATE INDEX IF NOT EXISTS idx_speakers_event ON speakers(event_id);
    CREATE INDEX IF NOT EXISTS idx_rooms_event ON rooms(event_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_event ON sessions(event_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_speaker ON sessions(speaker_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_room ON sessions(room_id);
    CREATE INDEX IF NOT EXISTS idx_workshops_event ON workshops(event_id);
    CREATE INDEX IF NOT EXISTS idx_attendees_event ON attendees(event_id);
    CREATE INDEX IF NOT EXISTS idx_budget_event ON budget_allocations(event_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_event ON tasks(event_id);
    CREATE INDEX IF NOT EXISTS idx_risks_event ON risks(event_id);
    CREATE INDEX IF NOT EXISTS idx_agent_msgs_event ON agent_messages(event_id);
    CREATE INDEX IF NOT EXISTS idx_missions_event ON agent_missions(event_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tool_exec_mission ON tool_executions(mission_id);
    CREATE INDEX IF NOT EXISTS idx_approvals_mission ON agent_approvals(mission_id);
  `);
}
