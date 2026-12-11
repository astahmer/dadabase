Feature: Connection setup

  Scenario: New connections start safe and explain invalid input
    Given I open the connections home page
    And I open the new connection form
    Then the new connection should default to read-only
    When I save the blank connection form
    Then I should see text "Check connection details"

  Scenario: The new-connection page deep link renders the creation form (H2)
    When I open the new connection page directly
    Then I should see the heading "New connection"
    And the new connection should default to read-only

  Scenario: A SQLite connection can be saved from individual fields
    Given I open the connections home page
    And I open the new connection form
    Then SQLite connections should default to read-only
    When I save a SQLite connection named "e2e-new-sqlite"
    Then I should see the saved connection named "e2e-new-sqlite"
    And the saved connection "e2e-new-sqlite" should be read-only

  Scenario: Saved connections are searchable and expose their safety mode
    Given I open the connections home page
    Then the saved connection "e2e-sqlite-readonly" should be read-only
    When I search saved connections for "unreachable"
    Then I should see the saved connection named "e2e-unreachable-pg"
    And I should not see the saved connection named "e2e-sqlite"
