# Vitae — AI Agent Master Build Plan

## Vision

**Vitae is the operating system for a person's professional life.**

Vitae captures, organizes, understands, and preserves a user's entire professional journey from their first job to retirement.

It is not:

- A CV builder
- A project management tool
- A traditional HR system
- A LinkedIn clone

It is:

- A Career Memory System
- A Professional Knowledge Graph
- A Personal Career Intelligence Platform
- A Digital Professional Twin

---

# Core Mission

Help people build a permanent, searchable, intelligent memory of their professional life.

Every:

- Job
- Role
- Project
- Skill
- Document
- Achievement
- Promotion
- Salary Change
- Team
- Manager
- Client
- Lesson Learned

becomes part of a connected professional timeline.

---

# Product Principles

## Principle 1: User-Centric

The user owns the data.

Companies are temporary.

The career is permanent.

---

## Principle 2: Timeline First

The primary view is always the Career Timeline.

Everything must connect to time.

---

## Principle 3: Everything Is Connected

Every object must be linkable.

Examples:

Project -> Skills

Project -> People

Project -> Documents

Project -> Company

Project -> Achievements

Skill -> Projects

Skill -> Career Growth

---

## Principle 4: AI-Assisted

AI should:

- Observe
- Understand
- Suggest

Never silently create important records.

User approval is required.

---

## Principle 5: Local First

Sensitive information should remain on the user's device whenever possible.

Cloud sync must be optional.

---

# Target User

Primary:

- Software Engineers
- Consultants
- ERP Professionals
- Technical Architects
- Analysts

Future:

- Any professional worker

---

# Core Data Model

## User

- Profile
- Career Timeline
- Career Graph

---

## Company

- Name
- Industry
- Location
- Start Date
- End Date

---

## Role

- Title
- Department
- Manager
- Salary
- Responsibilities

---

## Project

- Name
- Description
- Company
- Team
- Timeline
- Documents
- Skills Used

---

## Skill

- Name
- Category
- First Use Date
- Last Use Date
- Usage Frequency

---

## Person

- Colleague
- Manager
- Client
- Mentor

---

## Achievement

- Description
- Impact
- Related Project
- Date

---

## Document

- File
- URL
- Notes
- Tags

---

# System Architecture

## Layer 1: Career Timeline

Chronological representation of the user's professional life.

Examples:

- Joined company
- Started project
- Learned skill
- Promotion
- Salary increase
- Certification
- Achievement

---

## Layer 2: Knowledge Graph

Use Neo4j.

Every entity is connected.

The graph becomes the user's professional brain.

---

## Layer 3: Capture Engine

### Manual Capture

User manually adds:

- Companies
- Projects
- Skills
- Achievements
- Documents

### Assisted Capture

AI proposes events.

Example:

"Detected 27 files related to Oracle EAM Migration. Create project?"

### Auto Capture

Capture signals from:

- Local files
- Git repositories
- Outlook
- Gmail
- Calendar
- Teams
- Slack
- Jira
- GitHub

---

## Layer 4: Understanding Engine

Convert raw activity into meaningful career events.

Example:

Raw:

Opened migration.sql

Meaning:

Worked on Oracle EAM Data Migration Project

---

## Layer 5: Career Intelligence

User can ask:

- What projects used PL/SQL?
- Who did I collaborate with most?
- Which skills increased my salary?
- Show my biggest achievements.
- Build a CV for Solution Architect roles.

---

# Desktop Agent

## Purpose

Observe professional activity locally.

## Phase 1 Capabilities

### File Monitoring

Detect:

- New files
- Modified files
- File categories
- Project patterns

### Application Monitoring

Track usage of:

- VS Code
- SQL Developer
- TOAD
- IntelliJ
- SAP GUI
- Oracle Forms
- Other professional tools

### Git Monitoring

Track:

- Repositories
- Commits
- Branches
- Technologies

---

# MVP (Version 1)

Must be simple.

## Authentication

- Register
- Login
- Profile

## Companies

CRUD

## Roles

CRUD

## Projects

CRUD

## Skills

CRUD

## People

CRUD

## Documents

CRUD

## Timeline

Unified timeline view

## AI Chat

Basic career Q&A

---

# Version 2

Desktop Agent

- File Monitoring
- App Monitoring
- Git Monitoring

---

# Version 3

Integrations

- GitHub
- Jira
- Teams
- Slack
- Outlook
- Google Calendar

---

# Version 4

Career Intelligence

Generate:

- CVs
- Portfolios
- Achievement Reports
- Promotion Reports
- Skill Gap Analysis
- Career Insights

---

# UI/UX Requirements

Design Style:

- Premium
- Minimal
- Calm
- Modern
- Spacious

Inspired By:

- Linear
- Notion
- Arc Browser

Rules:

- Large whitespace
- Excellent typography
- Very limited colors
- Timeline-first navigation
- AI-first interactions

No enterprise dashboard clutter.

---

# Recommended Technology Stack

## Frontend

- Next.js
- TypeScript
- TailwindCSS
- shadcn/ui

## Backend

- FastAPI

## Database

- PostgreSQL

## Graph Database

- Neo4j

## Search

- Algolia

## AI

- OpenAI APIs

## Authentication

- Clerk or Auth.js

---

# Success Metrics

A successful Vitae user should be able to:

- Search their complete career history
- Reconstruct any project they worked on
- Generate a professional CV instantly
- Discover career patterns
- Understand skill growth over time
- Preserve professional knowledge permanently

---

# Final Product Statement

Vitae is a personal career memory platform that automatically captures, organizes, understands, and preserves a person's professional life, transforming years of work into a searchable, intelligent, lifelong knowledge graph.
