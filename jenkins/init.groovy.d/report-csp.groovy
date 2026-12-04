// jenkins/init.groovy.d/report-csp.groovy (SCP-135, docs/architecture/local-jenkins-runbook.md "Reports on the build page").
// Copy to ~/.jenkins/init.groovy.d/; Jenkins runs it at every start.
// Jenkins serves archived and published HTML (Allure Report, Playwright Report) with a Content-Security-Policy that blocks scripts,
// so those reports show a blank page. This Jenkins listens on 127.0.0.1 only and runs only this repo's pipelines (owner's choice, 2026-12-03),
// so the policy is relaxed to allow the reports' own scripts and styles. Frames and plugins stay blocked; nothing is loaded from other sites.
System.setProperty(
  "hudson.model.DirectoryBrowserSupport.CSP",
  "sandbox allow-scripts allow-same-origin allow-downloads; default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; " +
  "object-src 'none'; frame-ancestors 'self'"
)
