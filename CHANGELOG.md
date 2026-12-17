# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [4.2.0](https://github.com/teamstarter/graphql-web-hooks/compare/v4.1.0...v4.2.0) (2026-12-16)


### Features

* **delivery:** each delivery keeps every attempt in a new `attempts` column (JSON): `{ attempt, at, responseStatus, durationMs, error }`, oldest first. The first send of `deliver`, each retry of `retryDueDeliveries`, a resend and a test send append their attempt, in the same write as the rest of the row. `responseBody` stays the one of the last attempt. The GraphQL type of `webhookDelivery` and `DeliveryResult` expose `attempts`, and the type `DeliveryAttempt` is exported. Run `gwh migrate`: the deliveries sent before read `[]`. (TEA-4120)

## [4.1.0](https://github.com/teamstarter/graphql-web-hooks/compare/v4.0.0...v4.1.0) (2026-12-07)


### Features

* **scope:** every action stays in the scope of the request, and the hooks of the host are awaited. (TEA-3704)
* **delivery:** `createWebhookService` with `deliver` and `retryDueDeliveries`: one recorded delivery per webhook in the new `webhookDelivery` table, an HMAC signature, retries after 1 min, 10 min and 1 h, and a pause after repeated failures; the mutations of a settings page. (TEA-3705)


### Bug Fixes

* **cli:** `gwh migrate` reads a relative config path from the current folder, and no longer from its own folder. It prints its error and exits with 1 instead of an unhandled rejection. (TEA-3706)

## [4.0.0](https://github.com/teamstarter/graphql-web-hooks/compare/v3.3.1...v4.0.0) (2025-04-09)


### ⚠ BREAKING CHANGES

* **GSG:** Upgrade to the last version of GSG.

* **GSG:** Upgrade to the last version of GSG. ([f2135c4](https://github.com/teamstarter/graphql-web-hooks/commit/f2135c425a20136f6a5d30f35db136f8bb5e5e66))

### [3.3.1](https://github.com/teamstarter/graphql-web-hooks/compare/v3.3.0...v3.3.1) (2025-03-26)


### Bug Fixes

* **hooks:** Made the GWH hooks signatures match the GSG ones. ([582c386](https://github.com/teamstarter/graphql-web-hooks/commit/582c3868d791218dd6113cee117ad794ba17e2a5))

## [3.3.0](https://github.com/teamstarter/graphql-web-hooks/compare/v3.2.0...v3.3.0) (2025-03-26)


### Features

* **hooks:** Update hooks to the new GSG Signature. ([a08a468](https://github.com/teamstarter/graphql-web-hooks/commit/a08a46819b218d560ccec79d8f39630ae0b46753))

## [3.2.0](https://github.com/teamstarter/graphql-web-hooks/compare/v3.1.2...v3.2.0) (2025-03-24)


### Features

* **GSG:** Updgrate to GSG 9.0.1 ([0bb4723](https://github.com/teamstarter/graphql-web-hooks/commit/0bb472399ff94d08827f29f164da96712fcbbcf3))
* **SequelizeGeneratorPackage:** package updated ([4c39b7d](https://github.com/teamstarter/graphql-web-hooks/commit/4c39b7d420e1f53476f60bc201238a08bd0f2313))


### Bug Fixes

* **events:** "callWebhook" function and Add "hasWebhookForEvenType" function ([5e4a278](https://github.com/teamstarter/graphql-web-hooks/commit/5e4a27812a212b45262a490f49d64ec9967b8c65))

### [3.1.2](https://github.com/teamstarter/graphql-web-hooks/compare/v3.1.1...v3.1.2) (2024-06-04)


### Bug Fixes

* **CI:** Upgrade GSG to fix type error. ([9940275](https://github.com/teamstarter/graphql-web-hooks/commit/9940275cc74ec81be75feff395d365cc613db8a0))

### [3.1.1](https://github.com/teamstarter/graphql-web-hooks/compare/v3.1.0...v3.1.1) (2024-06-02)


### Bug Fixes

* **db:** Fix instance option. ([0f5a3ac](https://github.com/teamstarter/graphql-web-hooks/commit/0f5a3ac87dfd60bb732bd68d5931f981308374a0))

## [3.1.0](https://github.com/teamstarter/graphql-web-hooks/compare/v3.0.1...v3.1.0) (2024-06-02)


### Features

* **doc:** Avoid missing builds by adding the step to the test one. ([0ed9277](https://github.com/teamstarter/graphql-web-hooks/commit/0ed9277fe3abb8a1d8003a90bb623cb9d97c24a5))


### Bug Fixes

* **db:** Fix crash for real this time :) ([07519b0](https://github.com/teamstarter/graphql-web-hooks/commit/07519b0c57516dde0525b93db604703a32af9afd))

### [3.0.1](https://github.com/teamstarter/graphql-web-hooks/compare/v3.0.0...v3.0.1) (2024-06-02)


### Bug Fixes

* **db:** Fix crash and add a new test. ([fc11240](https://github.com/teamstarter/graphql-web-hooks/commit/fc1124018a34f2c392703aa14315ed275a544cb4))

## [3.0.0](https://github.com/teamstarter/graphql-web-hooks/compare/v2.1.0...v3.0.0) (2024-06-02)


### ⚠ BREAKING CHANGES

* **database:** Upgrade to the last version of graphql-sequelize-generator and change the getModels signature.

### Features

* **database:** Allow to provide a sequelizeInstance instead of a config. ([ec1ba64](https://github.com/teamstarter/graphql-web-hooks/commit/ec1ba64180b7b91c46e6c54bef587a892bf05f46))

## [2.1.0](https://github.com/teamstarter/graphql-web-hooks/compare/v2.0.1...v2.1.0) (2023-10-12)


### Features

* **SequelizeGeneratorPackage:** package updated ([#12](https://github.com/teamstarter/graphql-web-hooks/issues/12)) ([e5b67c3](https://github.com/teamstarter/graphql-web-hooks/commit/e5b67c33b535dff544af3afc317b0d01e92666dd))

### [2.0.1](https://github.com/teamstarter/graphql-web-hooks/compare/v2.0.0...v2.0.1) (2023-06-29)

## [2.0.0](https://github.com/teamstarter/graphql-web-hooks/compare/v1.4.1...v2.0.0) (2023-01-31)


### ⚠ BREAKING CHANGES

* **tech-dept:** Upgrade to Apollo 4 and add hint in documentation.

### Features

* **tech-dept:** Upgrade to Apollo 4 and add hint in documentation. ([e0709c7](https://github.com/teamstarter/graphql-web-hooks/commit/e0709c7cb2b361479f508f8f49760a3c26c8ce9f))

### [1.4.1](https://github.com/teamstarter/graphql-web-hooks/compare/v1.4.0...v1.4.1) (2021-12-14)

## [1.4.0](https://github.com/teamstarter/graphql-web-hooks/compare/v1.3.0...v1.4.0) (2021-10-19)


### Features

* **deps:** Move graphql-sequelize-generator to the peer deps. ([c42edf3](https://github.com/teamstarter/graphql-web-hooks/commit/c42edf3e5e5886a5a430e1fb8b051adbef224deb))

## [1.3.0](https://github.com/teamstarter/graphql-web-hooks/compare/v1.2.1...v1.3.0) (2021-06-29)


### Features

* **eventType:** delete eventype after webhook ([6e6eaf3](https://github.com/teamstarter/graphql-web-hooks/commit/6e6eaf3fb1d6512bedcaec376b19009b34ac6a25))
* **eventType:** update create ([14faeef](https://github.com/teamstarter/graphql-web-hooks/commit/14faeefef5c3c105aad7bbf01ec99294c6612ad7))

### [1.2.1](https://github.com/teamstarter/graphql-web-hooks/compare/v1.2.0...v1.2.1) (2021-06-24)

## [1.2.0](https://github.com/teamstarter/graphql-web-hooks/compare/v1.1.0...v1.2.0) (2021-06-23)


### Features

* **webhook:** add condition for hook ([29d3fce](https://github.com/teamstarter/graphql-web-hooks/commit/29d3fce725d9be3d404f701e87104f747b7798f5))
* **webhook:** add hook ([69a4f8e](https://github.com/teamstarter/graphql-web-hooks/commit/69a4f8ef535ef9aba3066b24d3d69fe653dc5952))

## [1.1.0](https://github.com/teamstarter/graphql-web-hooks/compare/v1.0.1...v1.1.0) (2021-06-21)


### Features

* **doc:** Improve documentation and pin dependencies. ([e3f7308](https://github.com/teamstarter/graphql-web-hooks/commit/e3f73081a163b40abed1549ea1dd9bc8de02265a))

### 1.0.1 (2021-06-21)
