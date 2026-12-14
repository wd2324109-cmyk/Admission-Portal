-- Admissions portal: column changes (production schema "core")
--  1. Vacancies + vacancy log: vacancy_ref_no becomes TEXT and holds the seat reference (was in group_desc);
--     group_desc is emptied; a new integer column emis holds the student EMIS (was in vacancy_ref_no).
--  2. Every column name becomes lower case; "Other marks" becomes batch_no and "Other_marks" becomes isdeleted (1 = deleted).
--  3. Unused columns are dropped (old marks columns and group_code). isactive, creation_ts and updation_ts are kept.
-- Run as the table owner (postgres). ONE transaction: if any statement fails, nothing changes.
-- BEFORE RUNNING:
--  * Deploy the matching portal code at the same time: the code reads the old names and layout.
--  * The older MSEnroll_API still uses group_code and the old names; stop it or update it too.
--  * The database has pglogical: if these tables are replicated, apply this through
--    pglogical.replicate_ddl_command or on the subscriber as well.
--  * "user" (access table) is a reserved word in PostgreSQL: always write it in double quotes.
--  * Take a backup first: DROP COLUMN cannot be undone without one.

BEGIN;

-- ---------- Seats class 9 (vacancies_9th) ----------
ALTER TABLE core.enrollment_vacancies_9th ADD COLUMN emis integer;
UPDATE core.enrollment_vacancies_9th SET emis = "Vacancy_Ref_no";
ALTER TABLE core.enrollment_vacancies_9th ALTER COLUMN "Vacancy_Ref_no" TYPE text USING "Group_desc";
UPDATE core.enrollment_vacancies_9th SET "Group_desc" = NULL;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "New_district" TO new_district;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "Group_desc" TO group_desc;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "Vacancy_Ref_no" TO vacancy_ref_no;
ALTER TABLE core.enrollment_vacancies_9th RENAME COLUMN "Vacancy_status" TO vacancy_status;
ALTER TABLE core.enrollment_vacancies_9th DROP COLUMN "Group_code";

-- ---------- Seats class 10 (vacancies_10th) ----------
ALTER TABLE core.enrollment_vacancies_10th ADD COLUMN emis integer;
UPDATE core.enrollment_vacancies_10th SET emis = "Vacancy_Ref_no";
ALTER TABLE core.enrollment_vacancies_10th ALTER COLUMN "Vacancy_Ref_no" TYPE text USING "Group_desc";
UPDATE core.enrollment_vacancies_10th SET "Group_desc" = NULL;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "New_district" TO new_district;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "Group_desc" TO group_desc;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "Vacancy_Ref_no" TO vacancy_ref_no;
ALTER TABLE core.enrollment_vacancies_10th RENAME COLUMN "Vacancy_status" TO vacancy_status;
ALTER TABLE core.enrollment_vacancies_10th DROP COLUMN "Group_code";

-- ---------- Seat log (vacancy_logs) ----------
ALTER TABLE core.enrollment_vacancy_logs ADD COLUMN emis integer;
UPDATE core.enrollment_vacancy_logs SET emis = "Vacancy_Ref_no";
-- In the log the seat reference is in Group_code (e.g. Girls-English-MBC-10167); Group_desc holds an old label (e.g. MBC/Eng/Female/001).
ALTER TABLE core.enrollment_vacancy_logs ALTER COLUMN "Vacancy_Ref_no" TYPE text USING "Group_code";
UPDATE core.enrollment_vacancy_logs SET "Group_desc" = NULL;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "New_district" TO new_district;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "Group_desc" TO group_desc;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "Vacancy_Ref_no" TO vacancy_ref_no;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "Vacancy_status" TO vacancy_status;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "Update_status_before" TO update_status_before;
ALTER TABLE core.enrollment_vacancy_logs RENAME COLUMN "Update_status_after" TO update_status_after;
ALTER TABLE core.enrollment_vacancy_logs DROP COLUMN "Group_code";

-- ---------- Students class 9 (students_master_9th) ----------
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Udise" TO udise;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Schoolname" TO schoolname;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Emis" TO emis;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Name" TO name;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Dob" TO dob;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Gender" TO gender;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Disability_status" TO disability_status;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Disability_desc" TO disability_desc;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Phone" TO phone;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "New_distc_name" TO new_distc_name;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Father_name" TO father_name;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Mother_name" TO mother_name;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Total-highest of two" TO "total-highest of two";
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Trust" TO trust;
-- Other_marks was availability (0 = hidden); as isdeleted, 1 = deleted/hidden and 0 = shown. Empty stays empty (= not deleted).
UPDATE core.enrollment_students_master_9th SET "Other_marks" = CASE WHEN "Other_marks" = 0 THEN 1 ELSE 0 END WHERE "Other_marks" IS NOT NULL;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Other_marks" TO isdeleted;
ALTER TABLE core.enrollment_students_master_9th RENAME COLUMN "Other marks" TO batch_no;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN mark1;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN mark2;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN mark3;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN mark4;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN mark5;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN total;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN pass;
ALTER TABLE core.enrollment_students_master_9th DROP COLUMN regno;

-- ---------- Students class 10 (students_master_10th) ----------
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Udise" TO udise;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Schoolname" TO schoolname;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Emis" TO emis;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Name" TO name;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Dob" TO dob;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Gender" TO gender;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Disability_status" TO disability_status;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Disability_desc" TO disability_desc;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Phone" TO phone;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "New_distc_name" TO new_distc_name;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Father_name" TO father_name;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Mother_name" TO mother_name;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Total-highest of two" TO "total-highest of two";
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Trust" TO trust;
-- Other_marks was availability (0 = hidden); as isdeleted, 1 = deleted/hidden and 0 = shown. Empty stays empty (= not deleted).
UPDATE core.enrollment_students_master_10th SET "Other_marks" = CASE WHEN "Other_marks" = 0 THEN 1 ELSE 0 END WHERE "Other_marks" IS NOT NULL;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Other_marks" TO isdeleted;
ALTER TABLE core.enrollment_students_master_10th RENAME COLUMN "Other marks" TO batch_no;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN mark1;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN mark2;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN mark3;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN mark4;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN mark5;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN total;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN pass;
ALTER TABLE core.enrollment_students_master_10th DROP COLUMN regno;

-- ---------- Student log (student_log) ----------
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Udise" TO udise;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Schoolname" TO schoolname;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Emis" TO emis;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Name" TO name;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Dob" TO dob;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Gender" TO gender;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Disability_status" TO disability_status;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Disability_desc" TO disability_desc;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "New_distc_name" TO new_distc_name;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "New_udise_type" TO new_udise_type;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "New_udise_code" TO new_udise_code;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "New_school_name" TO new_school_name;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Update_status_before" TO update_status_before;
ALTER TABLE core.enrollment_student_log RENAME COLUMN "Update_status_after" TO update_status_after;
ALTER TABLE core.enrollment_student_log DROP COLUMN mark3;
ALTER TABLE core.enrollment_student_log DROP COLUMN mark4;
ALTER TABLE core.enrollment_student_log DROP COLUMN mark5;
ALTER TABLE core.enrollment_student_log DROP COLUMN pass;
ALTER TABLE core.enrollment_student_log DROP COLUMN regno;

-- ---------- Access ----------
ALTER TABLE core.enrollment_access RENAME COLUMN "User" TO "user";
ALTER TABLE core.enrollment_access RENAME COLUMN "Class_level" TO class_level;

-- ---------- Checks: every count should be 0 ----------
SELECT 'v9 seats without a reference' AS check, count(*) FROM core.enrollment_vacancies_9th WHERE coalesce(trim(vacancy_ref_no), '') = ''
UNION ALL SELECT 'v9 group_desc not empty', count(*) FROM core.enrollment_vacancies_9th WHERE group_desc IS NOT NULL
UNION ALL SELECT 'v9 duplicate references', count(*) FROM (SELECT vacancy_ref_no FROM core.enrollment_vacancies_9th GROUP BY 1 HAVING count(*) > 1) d
UNION ALL SELECT 'columns still with capitals', count(*) FROM information_schema.columns
  WHERE table_schema = 'core' AND table_name IN ('enrollment_vacancies_9th','enrollment_vacancies_10th','enrollment_vacancy_logs','enrollment_students_master_9th',
  'enrollment_students_master_10th','enrollment_student_log','enrollment_access','enrollment_student_files_9th','enrollment_student_files_10th') AND column_name <> lower(column_name);

COMMIT;   -- use ROLLBACK; instead to try it without keeping anything
