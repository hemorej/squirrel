-- One-time setup, run as `postgres`. Then set the password with: \password squirreluser
CREATE ROLE squirreluser LOGIN;
CREATE DATABASE squirreldb OWNER squirreluser;
REVOKE CONNECT ON DATABASE squirreldb FROM PUBLIC;
