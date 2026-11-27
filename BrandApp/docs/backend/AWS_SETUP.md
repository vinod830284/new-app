# AWS setup, step by step (first time)

Who: the account owner (you), on your Mac. About 1–2 hours, once. After this, the infrastructure itself
(database, servers, storage, HTTPS) is created by code in the backend repo (AWS CDK), so you won't click
through dozens of console pages. Region everywhere: **Asia Pacific (Mumbai) `ap-south-1`**.

> Never share your root password, root access keys or any secret keys in chat, email or Git.
> You run the commands; nobody else needs your credentials.

## Part 1: Secure the account (console, 15 min)
1. Sign in at https://console.aws.amazon.com as the **root user** (the email you signed up with).
2. **Turn on MFA for root:** top-right account name → **Security credentials** → **Assign MFA device** →
   Authenticator app (Google Authenticator / Authy) → scan the QR code → enter two codes.
3. **Do not create access keys for root.** From now on root is only for billing emergencies.
4. Top-right region selector → **Asia Pacific (Mumbai)**.

## Part 2: Spending protection (console, 10 min)
1. Search **Billing and Cost Management** → **Budgets** → **Create budget** → *Use a template* →
   **Monthly cost budget** → amount e.g. **$60** → your email → Create. (You get mails at 85% and 100%.)
2. **Billing preferences** → turn on **Receive AWS Free Tier alerts** and **PDF invoices by email**.
3. Free tier and credits depend on how old your account is (AWS changed the free tier in 2025). Check
   **Billing → Credits / Free Tier** to see what you have.

## Part 3: Your daily login (IAM Identity Center, 20 min)
1. Search **IAM Identity Center** → **Enable** (choose *Enable with AWS Organizations* if asked; region Mumbai).
2. **Users** → **Add user** → your work email, first/last name → it emails you an invite → accept it,
   set a password and **register MFA**.
3. **Permission sets** → **Create permission set** → *Predefined* → **AdministratorAccess** → session
   duration 8 hours → Create.
4. **AWS accounts** → tick your account → **Assign users or groups** → your user → the
   AdministratorAccess permission set → Submit.
5. Copy the **AWS access portal URL** (Identity Center → Dashboard, looks like
   `https://d-xxxxxxxxxx.awsapps.com/start`). This is where you log in from now on, not as root.

## Part 4: Tools on your Mac (15 min)
```bash
brew install awscli          # AWS command line
aws --version                # must print aws-cli/2.x
brew install --cask docker   # Docker Desktop (start it once from Applications)
node --version               # 22.x recommended (the app already uses Node)
```
Connect the CLI to your Identity Center login:
```bash
aws configure sso
#  SSO session name:         brandapp
#  SSO start URL:            <your access portal URL from Part 3>
#  SSO region:               ap-south-1
#  SSO registration scopes:  (press Enter)
#  → a browser opens: approve
#  → choose your account and the AdministratorAccess role
#  CLI default client Region: ap-south-1
#  CLI default output format: json
#  CLI profile name:          brandapp
aws sts get-caller-identity --profile brandapp   # prints your account id: setup works
```
Each working day (sessions expire): `aws sso login --profile brandapp`.

## Part 5: Domain for HTTPS (10 min + DNS wait)
The API needs a name like `api.yourbrand.com` (and `api-staging.yourbrand.com`).
- **Already own a domain?** Keep it where it is; later we add 2–3 DNS records it asks for.
- **No domain yet?** Route 53 → **Registered domains** → **Register domain** (~$12–15/year for `.com`).
Tell me the domain; the certificate (free, AWS Certificate Manager) is created by the code.

## Part 6: Prepare the account for the infrastructure code (5 min)
Run once (I'll give you the backend repo with the code):
```bash
npx aws-cdk@2 bootstrap aws://<ACCOUNT_ID>/ap-south-1 --profile brandapp
```
After that, creating or updating staging is one command, run by you or by GitHub Actions:
```bash
npx cdk deploy BrandApi-Staging --profile brandapp
```

## What the code creates (staging), and rough monthly cost
Prices are approximate (Mumbai, on-demand, before credits); check the AWS pricing pages.
| Resource | Purpose | ≈ USD/month |
|---|---|---|
| VPC (no NAT gateway) | Private network | 0 |
| RDS PostgreSQL `db.t4g.micro`, 20 GB, daily backups | Database | 15–20 |
| ECS Fargate, 1 task 0.25 vCPU / 0.5 GB | NestJS API container | 9–12 |
| Application Load Balancer + HTTPS certificate | Public HTTPS endpoint | 18–22 |
| ECR | Docker images | < 1 |
| S3 + CloudFront | Product photos + CDN | 1–5 |
| Secrets Manager (≈5 secrets) | DB password, SMS/Razorpay keys | 2 |
| CloudWatch logs | Logs (14-day retention) | 1–5 |
| Public IPv4 addresses | Required by load balancer | 4–8 |
| **Total staging** | | **≈ 50–75** |
Redis is deferred (rate limits live in Postgres at first, as in the app) to save ≈ $15/month.
Production later ≈ 2× staging (two API tasks, a larger database, Multi-AZ when there are real users).

## Part 7: Deploys from GitHub (later, 10 min)
The code creates a GitHub OIDC role, so GitHub Actions can deploy **without any stored AWS keys**.
You add one repository variable (the role ARN it prints). Nothing secret goes into GitHub.

## Checklist to send me (no secrets)
- [ ] Root MFA on, budget alert set
- [ ] `aws sts get-caller-identity --profile brandapp` works (send the **account id** only)
- [ ] Domain name for the API
- [ ] Docker Desktop installed
