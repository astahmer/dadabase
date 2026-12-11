Feature: Connection page UX issues from issues.md

  Background:
    Given I have a SQLite sample database connection named "e2e-sqlite"

  Scenario: Sidebar collapses completely
    Given I open the "users" table
    When I collapse the sidebar
    Then the sidebar should be fully collapsed

  Scenario: AI assistant uses whole database schema context
    Given I open the "users" table
    When I open the AI assistant
    Then I should see text "not configured"
    And the AI assistant should require schema-sharing approval
    When I approve sharing schema context
    Then the AI assistant should mention the whole database schema

  Scenario: AI assistant unlocks ask UI after saving a key
    Given I open the "users" table
    And I store a fake OpenAI API key in localStorage
    When I open the AI assistant
    Then I should not see text "Provider configured"
    And the AI assistant should require schema-sharing approval
    When I approve sharing schema context
    Then the send button unlocks for a typed draft

  Scenario: SQL editor is unified without preview/editor tabs
    Given I open the "users" table
    When I expand the SQL query panel
    Then I should see the unified SQL editor
    And I should not see Preview or Editor mode tabs

  Scenario: SQL snippets menu opens near the trigger
    Given I open the "users" table
    When I expand the SQL query panel
    And I open the SQL snippets menu
    Then the SQL snippets menu content should be near the trigger

  Scenario: Saved query empty state opens a reviewable SQL workspace
    Given I have a SQLite sample database connection named "e2e-sqlite-no-favorites"
    And I open the "users" table
    When I open saved queries
    Then I should see text "No saved queries yet."
    When I open the saved query SQL workspace
    Then I should see the table-independent SQL workspace

  Scenario: Utility columns have no header filter buttons
    Given I open the "users" table
    Then I should not see column header filters for expand or select columns
    And I should see a column header filter for column "name"

  Scenario: Filters open ready to build a condition
    Given I open the "users" table
    When I open the table filter builder
    Then I should see the compact filter workbench

  Scenario: Incomplete filters stay local until applied
    Given I open the "users" table
    When I open the table filter builder
    And I apply the incomplete filter draft
    Then I should be told to finish the filter before it is shared

  Scenario: Multiple filter conditions apply together
    Given I open the "users" table
    When I apply filters for age greater than "25" and active equal to "1"
    Then I should see 1 filtered data row
    And the active filter summary should show 2 conditions

  Scenario: Multiple filters can match any condition
    Given I open the "users" table
    When I apply filters that match any of age greater than "30" or active equal to "1"
    Then I should see 3 filtered data row
    And the active filter summary should show 2 conditions

  Scenario: Grouping remains usable with filters
    Given I open the "users" table
    When I add a grouping for "active"
    Then I should see "active" in the grouping controls

  Scenario: Query logger is hidden until requested
    Given I open the "users" table
    Then the query logger should be hidden by default

  Scenario: Query history makes sensitive records searchable and clearable
    Given I open the "users" table
    When I open query history
    Then I should see query-history privacy controls

  Scenario: Schema explorer has a dedicated page
    When I open the dedicated schema explorer
    Then I should see the dedicated schema explorer

  Scenario: Schema explorer is reachable from the sidebar rail
    Given I open the "users" table
    When I open the schema explorer page from the sidebar rail
    Then I should see the dedicated schema explorer

  Scenario: Schema map has navigation and export controls
    Given I open the "users" table
    When I open the schema map
    Then I should see schema-map navigation controls

  Scenario: Joins open in an inline workspace
    Given I open the "users" table
    When I open the join builder
    Then I should see the inline join workspace

  Scenario: Join plan explains its result shape
    Given I open the "users" table
    When I open the join builder
    And I add the favorites relationship
    Then I should see the join result explanation

  Scenario: Relationships expand button has a tooltip
    Given I open the "users" table
    When I hover the relationships expand button for the first row
    Then I should see a tooltip containing "Expand relationships panel"

  Scenario: Table stays visible while refetching
    Given I open the "users" table
    Then I should see cell value "Alice" in column "name"
    When I refresh the table rows
    Then I should still see cell value "Alice" in column "name" while refreshing
    And the table body should not show loading skeletons

  Scenario: Refresh tooltip does not show 1970 epoch before first load settles
    Given I open the "users" table
    Then the refresh button tooltip should not mention 1970

  Scenario: Detach button is gone from the SQL editor
    Given I open the "users" table
    When I expand the SQL query panel
    Then I should not see a Detach button

  Scenario: Zen mode collapses sidebar and query logger
    Given I open the "users" table
    And the query logger panel is expanded
    When I enable zen mode
    Then the sidebar should be fully collapsed
    And the query logger panel should be collapsed
    And the connection page header should be hidden

  Scenario: Narrow viewport keeps Sort reachable via horizontal scroll
    Given I open the "users" table
    When I resize the viewport to 1280 by 720
    Then I can reach the order-by button in the filters toolbar

  Scenario: Mobile starts with a full-width table workspace
    Given I open the "users" table
    When I resize the viewport to 390 by 844
    Then the mobile sidebar should start collapsed
    When I open the mobile sidebar
    Then I should be able to browse tables in the mobile sidebar
