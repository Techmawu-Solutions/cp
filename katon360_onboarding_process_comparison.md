# Katon 360 Student and Teacher Onboarding

## Current-State Assessment, Moodle Comparison, and Proposed Future-State Process

**Document type:** Process review and system comparison\
**System under review:** Katon 360\
**Reference system:** Moodle\
**Purpose:** To document the existing student and teacher onboarding
process in Katon 360 and provide a baseline for comparison with another
system.

------------------------------------------------------------------------

## 1. Executive Summary

Katon 360 currently onboards students and teachers through a
spreadsheet-based process. Student and teacher records are compiled in
separate Excel workbooks and placed in designated folders. Developers
collect the files and run backend scripts to process the records. There
is currently no administrative user interface through which an
authorised administrator can independently complete the onboarding
process.

This arrangement provides a way to process records in bulk, but it
creates operational dependence on developers. It may also limit
visibility into validation errors, processing progress, duplicate
records, onboarding history, and accountability unless these
capabilities are handled elsewhere in the implementation.

Moodle provides a useful comparison. It supports user creation through
administrative tools, including bulk upload from a CSV file. Account
creation is distinct from course enrolment and role assignment: users
may need to be enrolled in the appropriate courses and assigned suitable
roles and groups. The exact setup depends on the Moodle site's
configuration.

This report documents the current Katon 360 process, compares it with
Moodle's general approach, and proposes a future-state workflow in which
authorised administrators can upload, validate, preview, process, and
review onboarding batches through a user interface.

## 2. Purpose and Objectives

The objectives of this report are to:

1.  Document the current student onboarding process in Katon 360.
2.  Document the current teacher onboarding process in Katon 360.
3.  Record the data fields used in the current Excel workbooks.
4.  Identify known limitations and risks in the current process.
5.  Describe Moodle's general user-upload and enrolment approach as a
    comparison point.
6.  Propose a future-state onboarding process for Katon 360.
7.  Establish questions and requirements to resolve before
    implementation.
8.  Provide a baseline for comparing Katon 360 with another system.

## 3. Scope and Assumptions

This report covers bulk onboarding of student and teacher records
associated with schools.

The current-state description is based on the process information
provided for Katon 360. It does not assume that the current backend
script lacks all validation, logging, or duplicate handling; those
implementation details need to be confirmed with the developers.

The Moodle section describes standard Moodle capabilities at a high
level. Moodle functionality depends on version, installed plugins,
permissions, and site configuration. Moodle is used here as a reference
model, not as proof that every Moodle installation follows exactly the
same workflow.

------------------------------------------------------------------------

## 4. Current Katon 360 Process (AS-IS)

### 4.1 Student Workbook Structure

Student information is compiled in an Excel workbook with the following
columns:

  -----------------------------------------------------------------------
  Column                              Intended purpose
  ----------------------------------- -----------------------------------
  Name of School                      Identifies the school associated
                                      with the student record.

  Name of student                     Identifies the student.

  Name of Class                       Specifies the student's class.

  Contact of Gardian (optional)       Stores an optional guardian
                                      contact. The existing heading uses
                                      the spelling "Gardian".

  Classcode                           Identifies the relevant class or
                                      class grouping.

  Admin Username                      Provides an administrator username
                                      associated with the record. Its
                                      exact operational purpose should be
                                      confirmed.

  School's Email                      Identifies the school's email
                                      address.
  -----------------------------------------------------------------------

### 4.2 Teacher Workbook Structure

Teacher information is compiled in a separate Excel workbook with the
following columns:

  -----------------------------------------------------------------------
  Column                              Intended purpose
  ----------------------------------- -----------------------------------
  Name of School                      Identifies the school associated
                                      with the teacher record.

  Teacher's Name                      Identifies the teacher.

  Subjects                            Specifies the subject or subjects
                                      assigned to the teacher.

  Username                            Identifies the teacher's account
                                      username.

  Password                            Supplies an initial password in the
                                      current workbook. The security and
                                      handling of this field should be
                                      reviewed.

  ICT Admin Credential Username       Identifies an ICT administrator
                                      credential username associated with
                                      the record. Its exact purpose and
                                      required permissions should be
                                      confirmed.
  -----------------------------------------------------------------------

### 4.3 Existing Workflow

1.  School student records are compiled in an Excel workbook.
2.  School teacher records are compiled in a separate Excel workbook.
3.  The workbooks are placed in designated folders named **Students**
    and **Teachers**.
4.  Developers collect the files from those folders.
5.  Developers execute a backend script to process the onboarding
    records.
6.  The script processes the records and onboards the accounts according
    to its implementation.
7.  Any follow-up, error correction, or confirmation depends on the
    existing developer workflow.

### 4.4 AS-IS Flow Diagram

``` mermaid
flowchart TD
    A[Compile school records] --> B[Student Excel workbook]
    A --> C[Teacher Excel workbook]
    B --> D[Students folder]
    C --> E[Teachers folder]
    D --> F[Developers collect files]
    E --> F
    F --> G[Developers execute backend script]
    G --> H[Records processed by script]
    H --> I[Accounts onboarded, subject to script behaviour]
```

### 4.5 Current-State Characteristics

-   Separate workbooks are used for students and teachers.
-   Files are organised in separate folders.
-   Developers are responsible for collecting the files and executing
    the onboarding script.
-   There is no administrative user interface for authorised staff to
    complete onboarding independently.
-   The exact validation rules, error reporting, duplicate handling,
    retry behaviour, and audit trail are not yet documented in this
    report and should be verified.

------------------------------------------------------------------------

## 5. Current-State Limitations and Risks

The following are process-level concerns to assess. They are not all
confirmed defects in the existing backend script.

### 5.1 Dependence on Developers

Routine onboarding requires developer involvement. This can create a
bottleneck when many schools need to be onboarded or when corrections
must be processed quickly.

### 5.2 Limited Administrative Self-Service

Without an administrative interface, authorised operational staff cannot
independently submit and process batches through a guided workflow.

### 5.3 Validation and Error Visibility

The process description does not establish whether the submitter
receives a preview of valid and invalid records, row-level error
messages, or a downloadable report. These capabilities should be
confirmed.

### 5.4 Duplicate and Repeat Upload Handling

The system needs a defined response when a record is uploaded more than
once or when a user already exists. Without clear rules, repeat
processing may create duplicates or unintentionally update existing
accounts.

### 5.5 School and Class Association

Each record must be associated with the correct school and, where
applicable, class and subject. The process should validate these
relationships rather than relying only on free-text names.

### 5.6 Credential Security

The teacher workbook includes a password field and an ICT administrator
credential username. Passwords in spreadsheets can be exposed through
file sharing, folder permissions, email forwarding, or retained copies.
The purpose of the ICT administrator field and the permissions it
implies should also be reviewed.

### 5.7 Auditability and Accountability

The process should make it possible to identify who submitted a batch,
who authorised or processed it, when processing occurred, how many
records succeeded, and which records failed. Whether the current system
already records this information requires verification.

------------------------------------------------------------------------

## 6. Moodle Reference Process

Moodle supports account administration through its administrative
interface and provides a bulk user-upload feature using CSV files.
Depending on the upload settings and the data supplied, the process can
create users, update selected user details, and support course enrolment
and group assignment.

An important distinction is that **creating a user account is not the
same as assigning that user to a course**. In Moodle, course enrolment
and role assignment determine the learning spaces and permissions
available to a user. The details depend on the site's configuration.

### 6.1 Typical Moodle Workflow

1.  An administrator with appropriate permissions accesses the Moodle
    administration interface.
2.  The administrator creates users individually or uploads a prepared
    CSV file.
3.  Moodle validates and processes the supplied records according to the
    upload settings.
4.  Where configured and supported by the supplied data, users can be
    enrolled in courses and assigned to groups.
5.  Appropriate roles, such as Student or Teacher, are applied in the
    relevant context.
6.  The administrator reviews the upload results and resolves reported
    errors.
7.  Users sign in and access the courses and activities available to
    them.

### 6.2 Moodle Flow Diagram

``` mermaid
flowchart TD
    A[Administrator accesses Moodle] --> B[Create users or upload CSV]
    B --> C[Validate and process records]
    C --> D[Review upload results]
    D --> E[Resolve errors if any]
    C --> F[Enrol users in courses where configured]
    F --> G[Assign appropriate roles and groups]
    G --> H[Users access assigned learning spaces]
```

### 6.3 Moodle Documentation

-   Moodle Docs --- Upload users:
    https://docs.moodle.org/501/en/upload_users
-   Moodle Docs --- Add users: https://docs.moodle.org/502/en/Add_users

These references describe general Moodle capabilities. The applicable
documentation should be checked against the exact Moodle version being
evaluated.

------------------------------------------------------------------------

## 7. Katon 360 and Moodle Comparison

  ----------------------------------------------------------------------------
  Process area      Current Katon 360 Typical Moodle    Comparison notes
                                      approach          
  ----------------- ----------------- ----------------- ----------------------
  Data preparation  Separate Excel    CSV upload for    Both can use
                    workbooks for     bulk user         structured bulk data;
                    students and      creation and      Katon 360 currently
                    teachers.         updates.          uses Excel files as
                                                        the hand-off format.

  Submission        Files are placed  An administrator  Moodle provides an
                    in Students and   uploads a file    administrative upload
                    Teachers folders. through the       route; Katon 360
                                      administrative    currently relies on
                                      interface.        folder hand-off.

  Processing        Developers run a  The authorised    Routine Katon 360
                    backend script.   administrator     onboarding is
                                      initiates upload  developer-dependent.
                                      processing.       

  Account creation  Handled by the    Can be handled    Both can support bulk
                    backend script.   through Moodle's  account creation, but
                                      user              the operational
                                      administration    interface differs.
                                      tools.            

  Validation        Exact behaviour   Upload processing Katon 360 should
                    of the script     provides          expose clear
                    must be           validation and    validation feedback in
                    confirmed.        results according its proposed
                                      to settings.      interface.

  Error handling    Current reporting The administrator Define row-level
                    and retry         can review upload errors and safe retry
                    behaviour are     results and       behaviour for Katon
                    undocumented      correct errors.   360.
                    here.                               

  Student class or  Workbook contains Course enrolment  A class code in a
  learning-space    Name of Class and and group         spreadsheet is not
  assignment        Classcode.        assignment can be necessarily equivalent
                                      configured.       to a Moodle course or
                                                        group; the data model
                                                        must be compared.

  Teacher subject   Workbook contains Teachers receive  Subject names alone
  assignment        Subjects.         roles in relevant may not define the
                                      courses; course   full teacher-course
                                      structure and     relationship.
                                      enrolment must be 
                                      configured.       

  School separation School name and   Access can be     Both systems require
                    school-related    configured using  explicit rules to
                    fields are        roles,            prevent cross-school
                    included in the   categories,       access.
                    workbooks.        cohorts, and      
                                      other controls.   

  Duplicate         Current behaviour Upload settings   Katon 360 needs
  handling          must be           can determine how documented create,
                    confirmed.        existing users    update, skip, and
                                      are handled.      conflict rules.

  Audit trail       Current logging   Moodle provides   Katon 360 should
                    is not            administrative    retain batch and
                    established by    logs, subject to  record-level
                    the process       configuration and processing history.
                    description.      permissions.      

  Self-service      No onboarding UI  Administrators    An administrative
                    currently exists  can use the       onboarding interface
                    for               built-in          is the principal
                    administrators.   interface if they proposed improvement
                                      have the required for Katon 360.
                                      permissions.      
  ----------------------------------------------------------------------------

### 7.1 Summary of the Comparison

The main difference is not simply Excel versus CSV. It is **who controls
and initiates the process, and how much visibility they receive**.

Katon 360 already has a bulk-data workflow supported by backend
automation. Moodle demonstrates a model in which an authorised
administrator can initiate bulk processing through a user interface and
review the outcome.

Katon 360 can retain its existing backend processing logic while
introducing a controlled interface around it. The interface should not
bypass validation, access control, or the safeguards already implemented
in the backend.

------------------------------------------------------------------------

## 8. Proposed Katon 360 Process (TO-BE)

### 8.1 Recommended Workflow

1.  **Select school or scope.** The administrator selects the school or
    schools they are authorised to manage.
2.  **Select onboarding type.** The administrator chooses Student
    Onboarding or Teacher Onboarding.
3.  **Download a template or upload a file.** Katon 360 provides a
    standard template and accepts supported Excel or CSV files.
4.  **Validate the file.** The system checks required fields, data
    formats, school identity, class codes, usernames, subject
    assignments, and other business rules.
5.  **Preview the records.** The administrator sees the total records,
    valid records, invalid records, duplicates, and records that may
    update existing accounts.
6.  **Confirm processing.** The administrator explicitly confirms the
    batch before changes are made.
7.  **Process records.** The backend creates or updates accounts and
    applies school, class, and subject relationships according to
    approved rules.
8.  **Review the outcome.** The system reports successes, failures,
    skipped records, and reasons for each failure.
9.  **Correct and retry.** The administrator corrects failed records and
    retries them without duplicating successful records.
10. **Retain the audit trail.** The system records the submitter,
    processing time, batch identifier, outcome, and relevant actions.

### 8.2 TO-BE Flow Diagram

``` mermaid
flowchart TD
    A[Authorised administrator signs in] --> B[Select school and onboarding type]
    B --> C[Upload student or teacher file]
    C --> D[Validate records]
    D --> E{Validation results}
    E -->|Errors found| F[Display row-level errors]
    F --> G[Correct file and upload again]
    G --> D
    E -->|Valid or approved exceptions| H[Preview and confirm batch]
    H --> I[Process records in backend]
    I --> J[Create or update accounts and relationships]
    J --> K[Show success, failure, and skipped counts]
    K --> L[Export results and retain audit trail]
    K --> M[Correct and retry failed records]
    M --> D
```

### 8.3 Suggested Administrative Modules

  -----------------------------------------------------------------------
  Module                              Core purpose
  ----------------------------------- -----------------------------------
  School Management                   View and select schools; verify
                                      school identifiers and permissions.

  Student Onboarding                  Upload student records, validate
                                      class associations, and process
                                      batches.

  Teacher Onboarding                  Upload teacher records, validate
                                      subject assignments, and process
                                      batches.

  Template Management                 Download approved templates and
                                      communicate required fields.

  Onboarding History                  View past batches, submitters,
                                      dates, status, and results.

  Error and Retry Management          Review failed records and retry
                                      them safely.

  Permissions and Audit               Restrict who can submit, approve,
                                      process, or review onboarding
                                      batches.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 9. Functional Requirements for Katon 360

The following requirements are proposed for discussion and
prioritisation.

### 9.1 File Upload and Validation

-   The system should accept approved student and teacher templates.
-   The system should identify missing required fields and invalid
    values before processing.
-   The system should validate school identifiers and class codes
    against the appropriate records.
-   The system should identify duplicate records within a file and
    potential matches with existing accounts.
-   The system should preview the records and validation results before
    processing.
-   The system should provide downloadable error reports with row
    numbers and understandable messages.

### 9.2 Account and Relationship Management

-   The system should create accounts only after the batch has passed
    the required validation and confirmation steps.
-   The system should associate each student with the correct school and
    class.
-   The system should associate each teacher with the correct school and
    approved subject or class assignments.
-   The system should define how existing accounts are handled during
    repeat uploads.
-   The system should avoid granting access to another school's records
    through incorrect associations.
-   The system should support safe processing of large batches and
    clearly report partial failures.

### 9.3 Permissions and Security

-   Only authorised users should be able to initiate onboarding.
-   Permissions should define whether an administrator can manage one
    school or multiple schools.
-   Privileged operations should be logged.
-   Passwords should not be stored or distributed in plain-text
    spreadsheets where a safer process is feasible.
-   The system should consider generating temporary credentials or
    secure account-activation links and requiring users to establish
    their own passwords.
-   The purpose and access implications of the ICT Admin Credential
    Username field should be confirmed before implementation.
-   Sensitive files should have controlled access and a defined
    retention policy.

### 9.4 Reporting and Audit

-   Each batch should receive a unique batch identifier.
-   The system should record the submitting administrator and processing
    timestamps.
-   The system should show counts for successful, failed, skipped, and
    updated records.
-   The system should retain record-level outcomes and error
    explanations.
-   The system should support safe retries without repeating successful
    operations unnecessarily.
-   The system should allow authorised users to review prior batches.

------------------------------------------------------------------------

## 10. Questions to Resolve Before Implementation

1.  **School identity:** Should the permanent Katon 360 school ID, the
    official school code, or both be used to identify a school? If
    temporary school codes are supported, how should they be replaced by
    official codes?
2.  **Class creation:** Must the class and class code already exist, or
    may onboarding create a missing class?
3.  **Teacher assignments:** Can one teacher be assigned to multiple
    subjects and classes? How are multiple values represented in the
    current workbook?
4.  **Existing accounts:** If a record already exists, should the system
    update it, skip it, or flag it for review?
5.  **Username uniqueness:** Is the username unique across the entire
    Katon 360 platform or only within a school?
6.  **Credentials:** How are initial passwords issued, reset, and
    changed securely?
7.  **ICT administrator field:** What is the precise purpose of ICT
    Admin Credential Username, and does it affect permissions or account
    ownership?
8.  **School-level permissions:** Who can onboard users for one school,
    several schools, or all schools?
9.  **Approvals:** Should a second administrator approve a batch before
    processing, or is confirmation by the submitting administrator
    sufficient?
10. **Error recovery:** Can failed rows be corrected and retried without
    reprocessing successful records?
11. **Audit and retention:** How long should uploaded files, processing
    reports, and audit records be retained?
12. **Notifications:** Should users, school administrators, or ICT
    administrators be notified when onboarding is completed or fails?

------------------------------------------------------------------------

## 11. Suggested Acceptance Criteria

The onboarding module should not be considered complete until the agreed
requirements have been tested. Suggested acceptance criteria include:

-   An authorised administrator can upload a student or teacher file
    without developer intervention.
-   The system rejects unsupported file formats and clearly identifies
    missing or invalid required fields.
-   The administrator can preview validation results before confirming
    processing.
-   Records are associated with the correct school and, where
    applicable, class and subject.
-   Duplicate and existing-account behaviour follows documented rules.
-   Invalid records do not silently appear to have succeeded.
-   A batch report shows successful, failed, skipped, and updated
    records.
-   Failed records can be corrected and retried safely.
-   Permissions prevent unauthorised users from onboarding records for
    schools outside their scope.
-   Passwords and privileged credentials are handled according to the
    approved security design.
-   The system records who initiated the batch, when it ran, and the
    outcome.
-   The process is tested with representative student and teacher files,
    including malformed rows, duplicates, missing classes, and repeat
    uploads.

------------------------------------------------------------------------

## 12. Conclusion

Katon 360 currently has a bulk onboarding process based on Excel
workbooks, designated folders, and a developer-executed backend script.
The principal known limitation is the absence of an administrative
interface for authorised staff to complete the process independently.

Moodle provides a relevant reference for administrator-led bulk user
management, validation feedback, and the distinction between account
creation and course enrolment. However, school-specific access rules and
the mapping between Katon 360's classes and subjects and Moodle's
courses, groups, and roles must be assessed separately.

The recommended direction is to retain reliable backend processing while
adding an administrative workflow for file upload, validation, preview,
confirmation, processing, reporting, error recovery, and audit history.
This would reduce dependence on developers for routine onboarding and
provide better operational control.

The next step is to compare this documented AS-IS and proposed TO-BE
process with the other system, using the same criteria: data
preparation, account creation, school separation, class and subject
assignment, validation, duplicate handling, permissions, error recovery,
and auditability.

------------------------------------------------------------------------

## Appendix A: Current Data Fields at a Glance

### Student workbook

-   Name of School
-   Name of student
-   Name of Class
-   Contact of Gardian (optional)
-   Classcode
-   Admin Username
-   School's Email

### Teacher workbook

-   Name of School
-   Teacher's Name
-   Subjects
-   Username
-   Password
-   ICT Admin Credential Username

## Appendix B: Comparison Checklist for Another System

Use this checklist when reviewing the other system.

-   [ ] Can an administrator onboard students without developer
    assistance?
-   [ ] Can an administrator onboard teachers without developer
    assistance?
-   [ ] Does the system support bulk uploads?
-   [ ] Which file formats are supported?
-   [ ] Can the administrator preview records before processing?
-   [ ] Are errors reported at row or record level?
-   [ ] Can users be assigned to schools, classes, groups, subjects, or
    courses?
-   [ ] Can one teacher be associated with multiple subjects or classes?
-   [ ] How are duplicate and existing accounts handled?
-   [ ] How are passwords and account activation handled?
-   [ ] Can access be restricted by school?
-   [ ] Is approval required before processing?
-   [ ] Can failed records be retried safely?
-   [ ] Is there a batch history and audit trail?
-   [ ] Can the administrator export a processing report?
-   [ ] What still requires technical or developer intervention?
