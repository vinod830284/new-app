# Senior engineering audit prompt (verbatim)

The prompt the user's senior uses to rate React Native codebases (saved from the first project chat,
2026-11-18). Phase 8 runs it against this app; the result and fixes are in `docs/audit/`.

---

React Native Senior Engineering Code Audit 

You are acting as a Senior/Staff React Native Engineer, Mobile Architect, and Code Quality Auditor. 

Your task is to perform a deep technical audit of this React Native codebase. 

Do NOT simply review formatting or ESLint issues. Evaluate whether this codebase is built using approaches that are appropriate for a production-grade, maintainable, scalable React Native application. 

The goal is to identify: 

Critical architectural problems 

Maintainability problems 

Scalability risks 

Performance problems 

Security concerns 

Poor React Native practices 

Poor TypeScript practices 

Incorrect state management patterns 

Excessive coupling 

Code duplication 

Technical debt 

Poor component architecture 

Testing gaps 

Dependency problems 

Potential future problems 

Areas where the current implementation is good 

Whether the current approach follows modern React Native best practices 

 

1. First Understand the Project 

Before making recommendations, inspect the project structure and understand: 

Application architecture 

Navigation architecture 

Feature/module organization 

Component hierarchy 

State management 

API/network layer 

Data/cache management 

Authentication/authorization 

Local storage 

Error handling 

Logging 

Analytics 

Push notifications 

Deep linking 

Native modules 

Third-party libraries 

Environment/configuration management 

Testing setup 

Build/release configuration 

Expo configuration, if applicable 

React Native version 

React version 

TypeScript configuration 

ESLint/Prettier configuration 

Package/dependency versions 

Do not judge individual files without understanding how the overall application works. 

 

2. Architecture Review 

Evaluate whether the architecture is appropriate for a production application. 

Check: 

Separation of concerns 

Feature-based vs technical-layer architecture 

UI/business/data separation 

Dependency direction 

Coupling between modules 

Reusability 

Modularity 

Single Responsibility Principle 

Dependency inversion 

Extensibility 

Domain/business logic placement 

API abstraction 

Repository/service patterns where appropriate 

Shared utilities 

Shared components 

Design system implementation 

Navigation separation 

State ownership 

Identify architectural decisions that may become problematic when the application grows. 

For every significant architectural issue explain: 

What is wrong 

Why it is a problem 

Current impact 

Future scalability impact 

Recommended architecture 

Example of how to refactor it 

 

3. Maintainability Audit 

Evaluate how easy it is for another experienced React Native developer to understand and modify this project. 

Check: 

Naming conventions 

File organization 

Component size 

Function size 

Complexity 

Code duplication 

Magic numbers/strings 

Repeated business logic 

Abstraction quality 

Component responsibilities 

Hook responsibilities 

Utility organization 

Comments/documentation 

Type definitions 

Dead code 

Unused imports 

Legacy patterns 

Temporary workarounds 

Technical debt 

Pay special attention to: 

Very large components 

Components doing too many things 

Hooks doing too many things 

Business logic inside UI components 

API calls directly inside UI components 

Repeated logic 

Hardcoded configuration 

Deeply nested conditional rendering 

Excessive prop drilling 

 

4. React & React Native Best Practices 

Check for: 

Incorrect use of useEffect 

Unnecessary useEffect 

Missing dependencies 

Infinite render risks 

Unnecessary re-renders 

Incorrect useMemo 

Incorrect useCallback 

Incorrect memoization 

State that can be derived instead of stored 

Improper state ownership 

Prop drilling 

Unnecessary context usage 

Incorrect refs 

Incorrect lifecycle handling 

Event listener cleanup 

Timer cleanup 

Subscription cleanup 

Async operation cleanup 

Race conditions 

Stale closures 

Component lifecycle issues 

Check whether React Native-specific APIs and patterns are being used correctly. 

 

5. TypeScript Audit 

Evaluate TypeScript quality. 

Check for: 

any 

unnecessary type assertions 

as abuse 

weak interfaces/types 

duplicated types 

incorrect generics 

nullable values 

unsafe optional chaining 

poorly typed API responses 

weak navigation types 

weak Redux/state types 

inconsistent type naming 

missing return types where useful 

type leakage across layers 

Determine whether TypeScript is actually providing meaningful compile-time safety. 

Give specific examples where the code is effectively behaving like JavaScript despite using TypeScript. 

 

6. State Management Audit 

Identify the state-management solution being used. 

Evaluate: 

Global state 

Local state 

Server state 

Cached state 

Derived state 

Persistent state 

Context 

Redux/Zustand/Jotai/etc., if used 

Check whether state is stored at the correct level. 

Identify: 

Unnecessary global state 

Duplicate state 

Server state incorrectly stored globally 

Excessive Context usage 

Large global stores 

Poor store separation 

State synchronization problems 

Persistence problems 

Race conditions 

Recommend improvements where necessary. 

 

7. API & Data Layer Audit 

Review: 

API architecture 

HTTP client configuration 

Authentication handling 

Token refresh 

Error handling 

Retry logic 

Request cancellation 

Request deduplication 

Caching 

Pagination 

Offline handling 

Loading states 

Empty states 

Error states 

API response typing 

Serialization/deserialization 

Network timeout handling 

Determine whether API/network logic is properly separated from UI code. 

 

8. Performance Audit 

Perform a serious React Native performance review. 

Look for: 

Unnecessary re-renders 

Large component trees 

Poor FlatList usage 

ScrollView containing large datasets 

Missing list optimization 

Expensive calculations during render 

Large images 

Unoptimized images 

Heavy JS-thread operations 

Excessive bridge/native communication 

Memory leaks 

Unnecessary animations 

Expensive effects 

Excessive state updates 

Poor memoization 

Large bundles 

Heavy dependencies 

Startup performance issues 

For each performance issue classify it as: 

🔴 Critical 

🟠 High 

🟡 Medium 

🔵 Low 

Do not recommend memoization everywhere. Only recommend it where it provides meaningful value. 

 

9. Security Audit 

Check for: 

Hardcoded secrets 

API keys 

Tokens 

Sensitive data logging 

Insecure storage 

Authentication weaknesses 

Authorization assumptions 

Unsafe deep links 

Sensitive information in AsyncStorage/local storage 

Debug logs in production 

Insecure API configuration 

Certificate/SSL-related concerns 

Improper environment variables 

WebView security issues 

Dependency vulnerabilities 

Clearly distinguish: 

Actual vulnerabilities 

Potential risks 

General hardening recommendations 

Do not claim something is a security vulnerability unless the code provides enough evidence. 

 

10. Error Handling & Reliability 

Evaluate: 

Error boundaries 

API errors 

Unexpected exceptions 

Promise rejection handling 

Async errors 

User-facing error states 

Retry behavior 

Logging 

Crash reporting 

Recovery mechanisms 

Offline scenarios 

Network failures 

Native module failures 

Check whether the application can gracefully recover from common failures. 

 

11. Testing Audit 

Review the existing testing strategy. 

Check: 

Unit tests 

Component tests 

Integration tests 

E2E tests 

Navigation testing 

API mocking 

Business logic testing 

Critical user-flow testing 

Edge cases 

Error scenarios 

Identify critical code that currently has no meaningful test coverage. 

Do NOT judge the project only by test percentage. 

Focus on whether the important business behavior is protected by tests. 

 

12. Dependencies & Package Audit 

Inspect package.json and dependency usage. 

Check: 

Outdated dependencies 

Duplicate libraries solving the same problem 

Unnecessary dependencies 

Heavy dependencies 

Deprecated packages 

Packages incompatible with current React Native/Expo versions 

Native dependency risks 

Libraries that could create future maintenance problems 

Do not recommend replacing a dependency merely because another library exists. 

Only recommend replacement when there is a meaningful technical reason. 

 

13. Scalability Audit 

Imagine this application grows to: 

2x current features 

5x current developers 

10x current users 

Multiple product modules 

Multiple backend services 

Multiple environments 

Evaluate whether the current architecture can handle that growth. 

Identify: 

Architectural bottlenecks 

Coupling 

Shared-code problems 

Global-state problems 

Navigation complexity 

Component complexity 

API-layer problems 

Build/release complexity 

Developer onboarding difficulties 

Explain which problems are acceptable at the current scale and which should be fixed now. 

 

14. Code Smell Detection 

Look specifically for: 

God components 

God hooks 

God stores 

Prop drilling 

Callback pyramids 

Deep nesting 

Boolean explosion 

Conditional rendering complexity 

Duplicate business logic 

Copy-paste code 

Hidden side effects 

Tight coupling 

Premature abstraction 

Over-engineering 

Under-engineering 

Feature leakage 

Circular dependencies 

Dead code 

Do not recommend abstractions simply for the sake of abstraction. 

 

15. Modern React Native Assessment 

Determine whether the codebase follows current React Native practices appropriate for its actual version and environment. 

Consider: 

New Architecture 

Hermes 

Expo best practices, if applicable 

React Native performance patterns 

Modern navigation patterns 

Modern state/data management 

Native module architecture 

EAS/build configuration 

OTA update considerations 

Development/production configuration 

Do not recommend newer technologies simply because they are newer. 

Recommendations must be compatible with the project's current technology stack unless a migration is genuinely justified. 

 

15A. Mandatory Production Requirements 

The following capabilities are mandatory for every production-grade React Native application. 

The auditor MUST explicitly verify each item and report its implementation status as: 

✅ Implemented correctly 

⚠️ Partially implemented 

❌ Missing 

🔴 Critical gap 

Do not treat missing mandatory requirements as optional improvements. 

1. Crash Reporting — Mandatory 

Every production application MUST have crash reporting implemented. 

Check for: 

Crashlytics / Sentry / equivalent crash reporting 

JavaScript crash reporting 

Native iOS crash reporting 

Native Android crash reporting 

Crash stack traces 

Release/version tracking 

Environment tracking 

User/session context where appropriate 

Crash breadcrumbs/logs 

Production crash monitoring 

Ability to identify crashes by app version 

Verify that crash reporting is actually initialized in the production application and is not only installed as a dependency. 

 

2. Analytics — Mandatory 

Every production application MUST have a proper analytics solution. 

Check for: 

Analytics SDK integration 

Screen/page tracking 

Important user actions/events 

Conversion/business events where applicable 

App lifecycle events 

User/session identification where appropriate 

Event naming consistency 

Event parameter consistency 

Production/development environment separation 

Privacy-conscious analytics implementation 

Check whether analytics are implemented systematically rather than through random tracking calls throughout UI components. 

 

3. Error Boundaries — Mandatory 

Every production React Native application MUST have appropriate error boundaries. 

Check for: 

Root-level error boundary 

Feature/screen-level boundaries where appropriate 

Fallback UI 

Crash/error reporting integration 

Recovery/retry mechanism where appropriate 

Protection against one component failure crashing the entire application 

Proper handling of unexpected rendering errors 

Verify that Error Boundaries are connected to the crash-reporting system. 

 

4. Global Error & Promise Handling — Mandatory 

Check for handling of: 

Unhandled JavaScript exceptions 

Unhandled Promise rejections 

API failures 

Network failures 

Async operation failures 

Native module failures 

Unexpected runtime errors 

Verify that errors are: 

Captured 

Logged appropriately 

Reported when necessary 

Presented to the user appropriately 

Recoverable where possible 

 

5. Force Update / Minimum Supported Version — Mandatory 

Every production application MUST have a backend-controlled force-update mechanism. 

The minimum supported app version MUST NOT be hardcoded permanently inside the mobile application. 

Check for: 

Backend-controlled minimum supported version 

Current/latest available version 

iOS version configuration 

Android version configuration 

Platform-specific version rules where required 

Semantic/version-code comparison 

Force-update flag or minimum-version configuration 

Soft update capability where appropriate 

Remote configuration 

Update API failure handling 

Offline behavior 

Store URL configuration 

Ability to force users to update after critical releases/security fixes 

Example expected flow: 

App Launch 
    ↓ 
Fetch App Configuration 
    ↓ 
Backend Returns Minimum Supported Version 
    ↓ 
Compare Installed Version 
    ↓ 
Is Installed Version < Minimum Version? 
    ├── YES → Force Update Screen 
    │           ↓ 
    │       App Store / Play Store 
    │ 
    └── NO → Continue Application 
 

The auditor MUST identify a missing backend-controlled force-update mechanism as a production-readiness gap. 

 

6. Production Logging — Mandatory 

Check for a structured logging strategy. 

Verify: 

Development logs are disabled/restricted in production 

Sensitive information is never logged 

API errors are logged appropriately 

Important application events can be diagnosed 

Logs can be correlated with crash reports 

Logging levels are configurable 

Debug console.log statements are not unnecessarily shipped to production 

 

7. Environment Configuration — Mandatory 

Check for proper separation of: 

Development 

QA/Test 

Staging 

Production 

Verify: 

API base URLs 

Analytics configuration 

Crash-reporting configuration 

Feature flags 

App identifiers 

Store configuration 

Environment-specific secrets/configuration 

No production credentials hardcoded in source code 

 

8. Remote Configuration / Feature Control — Mandatory for Relevant Projects 

Where the product requires controlled feature rollout, the application should support backend/remote configuration. 

Check for: 

Feature flags 

Remote configuration 

Kill switches for critical features 

Controlled feature rollout 

Backend-driven configuration 

Ability to disable problematic functionality without releasing a new mobile build 

If not required by the product, mark it as Not Applicable rather than treating it as a failure. 

 

9. Release & Version Tracking — Mandatory 

Check for: 

App version 

Build number/version code 

Release environment 

Release tracking in crash reporting 

CI/CD build configuration 

Production release process 

OTA update strategy where applicable 

Native build/version compatibility 

Every production crash or error should be traceable to a specific application release. 

 

10. Mandatory Production Readiness Checklist 

At the end of the audit, create this table: 

Requirement 

Status 

Evidence 

Severity 

Recommendation 

Crash Reporting 

✅/⚠️/❌ 

File/path/config 

Critical/High/etc. 

Fix 

Analytics 

✅/⚠️/❌ 

File/path/config 

Critical/High/etc. 

Fix 

Error Boundaries 

✅/⚠️/❌ 

File/path/component 

Critical/High/etc. 

Fix 

Global Error Handling 

✅/⚠️/❌ 

File/path 

Critical/High/etc. 

Fix 

Backend Force Update 

✅/⚠️/❌ 

API/config 

Critical/High/etc. 

Fix 

Production Logging 

✅/⚠️/❌ 

File/path 

Critical/High/etc. 

Fix 

Environment Management 

✅/⚠️/❌ 

Config files 

Critical/High/etc. 

Fix 

Remote Configuration 

✅/⚠️/❌/N/A 

File/path 

High/Medium/etc. 

Fix 

Release Tracking 

✅/⚠️/❌ 

Build/CI config 

High/Medium/etc. 

Fix 

Mandatory Requirement Rule 

If any of the following are completely missing from a production application: 

Crash reporting 

Analytics 

Error boundaries 

Global error handling 

Backend-controlled force update 

the auditor MUST explicitly mention it in 🚨 Critical Issues or 🟠 High Priority Issues, depending on the actual risk and project context. 

Do not award a 9/10 production-grade rating when mandatory production safeguards are missing without explicitly explaining why. 

16. Critical Issues First 

Create a section called: 

🚨 Critical Issues 

List issues that should be addressed before adding significant new features. 

For each issue provide: 

Severity: Critical / High / Medium / Low 

Location: file/path/component 

Problem: 

Why it matters: 

Risk: 

Recommended fix: 

Priority: P0 / P1 / P2 / P3 

 

17. Rating System 

Give the project a rating out of 10. 

Do NOT give an arbitrary score. 

Use the following categories: 

Category 

Score 

Architecture 

/10 

Maintainability 

/10 

Scalability 

/10 

React/React Native Practices 

/10 

TypeScript Quality 

/10 

State Management 

/10 

Performance 

/10 

Security 

/10 

Error Handling & Reliability 

/10 

Testing 

/10 

Dependency Management 

/10 

Code Quality 

/10 

Then calculate: 

Overall Engineering Quality: X/10 

Explain exactly why the score was given. 

 

18. Rating Interpretation 

Use this scale: 

9–10 

Excellent production-grade engineering quality. Minor improvements only. 

8–8.9 

Very strong architecture and code quality with some improvements required. 

7–7.9 

Good overall quality but there are meaningful technical-debt or scalability concerns. 

6–6.9 

Acceptable but several areas require improvement before the application grows significantly. 

5–5.9 

Significant technical debt. Refactoring should be prioritized. 

Below 5 

Major architectural/code-quality problems that could seriously affect maintainability, reliability, or scalability. 

Do not artificially inflate the score. 

 

19. What's Good 

Do not make this audit purely negative. 

Create: 

✅ What's Already Good 

Identify practices that are genuinely well implemented. 

Explain why they are good and whether they should be preserved. 

 

20. Refactoring Roadmap 

Create a practical roadmap: 

P0 — Fix Immediately 

Critical bugs, security issues, architecture problems or reliability risks. 

P1 — Fix Soon 

Issues that will create significant maintenance/performance/scalability problems. 

P2 — Improve 

Technical debt and quality improvements. 

P3 — Nice to Have 

Optimization and polish that can wait. 

For each item include: 

Problem 

Recommended solution 

Estimated complexity: Low / Medium / High 

Expected benefit 

 

21. Developer Experience 

Evaluate how easy it is for a new React Native developer to join the project. 

Check: 

Project structure 

Naming 

Documentation 

Environment setup 

Scripts 

Code discoverability 

Shared components 

Types 

Architecture consistency 

Testing 

Build process 

Give a separate: 

Developer Experience Score: X/10 

 

22. Final Executive Summary 

At the end provide: 

Executive Summary 

Overall Score: X/10 

Architecture: X/10 

Maintainability: X/10 

Scalability: X/10 

Performance: X/10 

Security: X/10 

Testing: X/10 

Then answer these questions directly: 

Is this codebase production-ready? 

Is the architecture scalable? 

Is it easy for another developer to maintain? 

Are there any critical issues? 

What are the top 5 things we should fix? 

What should NOT be changed because it is already good? 

What technical debt should we plan for? 

What could become a serious problem if the application grows? 

Would you approve this architecture for a large production application? 

What should the team focus on during the next development cycle? 

 

IMPORTANT AUDIT RULES 

Rule 1 — Inspect Before Judging 

Do not make assumptions based on a few files. 

Rule 2 — Evidence-Based 

Every significant criticism must reference the actual file/component/code pattern that caused the concern. 

Rule 3 — Severity Matters 

Do not treat formatting issues and architectural failures equally. 

Rule 4 — Avoid Over-Engineering 

Do not recommend complex architecture when a simpler approach is appropriate. 

Rule 5 — Don't Rewrite Everything 

The goal is to improve the existing codebase, not replace it unnecessarily. 

Rule 6 — Modern ≠ Automatically Better 

Only recommend newer libraries/patterns when they solve an actual problem. 

Rule 7 — Production Perspective 

Evaluate the application as if it will be maintained for the next 3–5 years by multiple developers. 

Rule 8 — Be Critical 

Do not give a high score simply because the code compiles or looks clean. 

Rule 9 — Be Practical 

Recommendations should be realistic for an existing production React Native project. 

Rule 10 — Distinguish Facts From Opinions 

Clearly separate: 

Confirmed issue 

Potential risk 

Recommended improvement 

Optional optimization 

 

Required Final Output Structure 

Return the audit in exactly this structure: 

React Native Engineering Audit 

1. Executive Summary 

2. Technology & Architecture Overview 

3. 🚨 Critical Issues 

4. 🟠 High Priority Issues 

5. 🟡 Medium Priority Issues 

6. 🔵 Low Priority / Nice-to-Have Improvements 

7. Architecture Review 

8. Maintainability Review 

9. Scalability Review 

10. React & React Native Review 

11. TypeScript Review 

12. State Management Review 

13. API & Data Layer Review 

14. Performance Review 

15. Security Review 

16. Error Handling & Reliability 

17. Testing Review 

18. Dependency Review 

19. Code Smells & Technical Debt 

20. What's Already Good 

21. Rating Dashboard 

Category 

Score 

Architecture 

X/10 

Maintainability 

X/10 

Scalability 

X/10 

React/React Native Practices 

X/10 

TypeScript 

X/10 

State Management 

X/10 

Performance 

X/10 

Security 

X/10 

Reliability 

X/10 

Testing 

X/10 

Dependencies 

X/10 

Code Quality 

X/10 

Overall 

X/10 

22. Top 5 Recommendations 

23. Refactoring Roadmap 

24. Developer Experience Score 

25. Final Verdict 

Keep the final verdict factual and engineering-focused. 

Do not simply say "good" or "bad". 

Explain the current maturity level, the most important risks, and what needs to happen to move the project toward a 9/10 production-grade React Native codebase.
