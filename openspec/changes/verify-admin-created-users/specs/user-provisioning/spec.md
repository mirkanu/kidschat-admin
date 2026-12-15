# user-provisioning — Delta

## ADDED Requirements

### Requirement: Admin-created accounts are verified on creation

The admin panel SHALL create accounts that can sign in to LibreChat
immediately, without an email verification round trip.

#### Scenario: A child account is created

- **WHEN** a parent creates a child account through the admin panel
- **THEN** the stored user document has `emailVerified: true`
- **AND** the stored user document has `provider: "local"`
- **AND** the child can sign in to LibreChat with the password that was set
  for them

#### Scenario: A parent account is created

- **WHEN** a parent creates another parent account through the admin panel
- **THEN** the stored user document has `emailVerified: true`
- **AND** the stored user document has `provider: "local"`

### Requirement: A new child can chat without waiting for the daily reset

The admin panel SHALL give a newly created child their budget allowance and
the budget bookkeeping records immediately.

#### Scenario: A new child is created

- **WHEN** a child account is created
- **THEN** a `balances` document exists for the child, holding the daily
  budget allowance in `tokenCredits`
- **AND** a `balance_state` document exists for the child
- **AND** the child's daily allowance matches the effective daily cap for
  that child, the same value the midnight cron applies

### Requirement: A new child can use the presets

The admin panel SHALL grant a newly created child read/use access to the
presets, the same access the existing children hold.

#### Scenario: A new child is created

- **WHEN** a child account is created
- **THEN** an ACL entry exists granting the child read/use permission on each
  of the six presets
- **AND** the ACL entries carry the `agent_viewer` access role

#### Scenario: Provisioning runs twice for the same child

- **WHEN** provisioning runs for a child who already has the grants
- **THEN** no duplicate ACL entries are created

### Requirement: A provisioning failure does not lose the account

The admin panel SHALL treat provisioning as best-effort, after the account
itself has been created.

#### Scenario: Provisioning fails

- **WHEN** the account is created but provisioning raises an error
- **THEN** the account still exists
- **AND** the admin panel still reports the created account
- **AND** the failure is logged
