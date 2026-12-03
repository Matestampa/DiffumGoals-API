// Generates e2e/diffum_dreams.postman_collection.json (Postman v2.1, also importable in Insomnia)
// Usage: node e2e/make_fixtures.js && node e2e/build_collection.js
// Scope: smoke/happy path only. Validation and error paths are covered by the Jest integration tests.
const fs = require("fs");
const path = require("path");

const test = (lines) => ({ listen: "test", script: { type: "text/javascript", exec: lines } });
const pre = (lines) => ({ listen: "prerequest", script: { type: "text/javascript", exec: lines } });

const AUTH = [{ key: "Cookie", value: "token={{token}}" }];
const url = (p, q = []) =>
  `{{baseUrl}}${p}${q.length ? "?" + q.map(([k, v]) => `${k}=${v}`).join("&") : ""}`;
const form = (fields, src) => ({
  mode: "formdata",
  formdata: [
    ...fields.map(([key, value]) => ({ key, value, type: "text" })),
    { key: "img", type: "file", src },
  ],
});
const item = (name, method, urlObj, { headers = [], body, pre: p, tests, noRedirect } = {}) => ({
  name,
  event: [...(p ? [p] : []), test(tests)],
  request: { method, header: headers, body, url: urlObj },
  ...(noRedirect ? { protocolProfileBehavior: { followRedirects: false } } : {}),
});

const ok = `pm.test("status 200", () => pm.response.to.have.status(200));`;
const myGoal = `const g = pm.response.json().data.goals.find(x => x._id === pm.collectionVariables.get("goalId"));`;

const collection = {
  info: {
    _postman_id: require("crypto").randomUUID(),
    name: "Diffum Dreams API - E2E",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    description:
      "Smoke/happy-path E2E against a running API (+ MongoDB, S3, CloudFront). Run in order.\n" +
      "Google OAuth can't be automated: set `token` to a valid `token` cookie (e.g. a JWT minted with the env's JWT_SECRET).\n" +
      "newman run diffum_dreams.postman_collection.json --working-dir . --env-var token=XXX",
  },
  variable: [
    { key: "baseUrl", value: "http://localhost:3000" },
    { key: "token", value: "" },
    { key: "limitDate", value: "" },
    { key: "goalId", value: "" },
  ],
  item: [{ name: "E2E flow", item: [
    item("1. GET /serverUp", "GET", url("/serverUp"), { tests: [ok] }),
    item("2. GET /users/auth/google redirects to Google", "GET", url("/users/auth/google"), {
      noRedirect: true,
      tests: [
        `pm.test("redirect 302", () => pm.response.to.have.status(302));`,
        `pm.test("goes to Google", () => pm.expect(pm.response.headers.get("Location") || "").to.include("accounts.google.com"));`,
      ],
    }),
    item("3. GET /users/isLoggedIn without cookie -> 401", "GET", url("/users/isLoggedIn"), {
      tests: [`pm.test("status 401", () => pm.response.to.have.status(401));`],
    }),
    item("4. GET /users/isLoggedIn with token", "GET", url("/users/isLoggedIn"), {
      headers: AUTH,
      tests: [
        ok,
        `const d = pm.response.json().data;`,
        `pm.test("has user_id and username", () => { pm.expect(d).to.have.property("user_id"); pm.expect(d).to.have.property("username"); });`,
      ],
    }),
    item("5. POST /goals/new", "POST", url("/goals/new"), {
      headers: AUTH,
      pre: pre([`pm.collectionVariables.set("limitDate", new Date(Date.now() + 30*24*3600*1000).toISOString());`]),
      body: form([["descr", "My e2e goal"], ["limit_date", "{{limitDate}}"]], "fixtures/goal.png"),
      tests: [
        ok,
        `const d = pm.response.json().data;`,
        `pm.test("goal_id is 24 hex", () => pm.expect(d.goal_id).to.match(/^[a-f0-9]{24}$/));`,
        `pm.test("img_url is a URL", () => pm.expect(d.img_url).to.match(/^https?:\\/\\//));`,
        `pm.collectionVariables.set("goalId", d.goal_id);`,
      ],
    }),
    item("6. GET /goals/all", "GET", url("/goals/all"), {
      tests: [
        ok,
        `const d = pm.response.json().data;`,
        `pm.test("goals array + nextPage", () => { pm.expect(d.goals).to.be.an("array"); pm.expect(d).to.have.property("nextPage"); });`,
      ],
    }),
    item("7. GET /goals/myGoals contains new goal", "GET", url("/goals/myGoals"), {
      headers: AUTH,
      tests: [
        ok,
        myGoal,
        `pm.test("goal found", () => pm.expect(g).to.exist);`,
        `pm.test("signed image URLs, no internal fields", () => { pm.expect(g).to.have.property("img_latest"); pm.expect(g).to.not.have.property("user_id"); });`,
      ],
    }),
    item("8. POST /goals/complete", "POST", url("/goals/complete"), {
      headers: AUTH,
      body: form([["goal_id", "{{goalId}}"]], "fixtures/completed.png"),
      tests: [
        ok,
        `pm.test("same goal_id", () => pm.expect(pm.response.json().data.goal_id).to.eql(pm.collectionVariables.get("goalId")));`,
      ],
    }),
    item("9. GET /goals/myGoals shows goal completed", "GET", url("/goals/myGoals"), {
      headers: AUTH,
      tests: [
        ok,
        myGoal,
        `pm.test("completed with img_completed", () => { pm.expect(g.completed).to.be.true; pm.expect(g).to.have.property("img_completed"); });`,
      ],
    }),
    item("10. POST /users/logout", "POST", url("/users/logout"), {
      headers: AUTH,
      tests: [
        ok,
        `pm.test("token cookie cleared", () => pm.expect(pm.response.headers.get("Set-Cookie") || "").to.match(/token=;/));`,
      ],
    }),
  ]}],
};

fs.writeFileSync(path.join(__dirname, "diffum_dreams.postman_collection.json"), JSON.stringify(collection, null, 2));
console.log("ok");
