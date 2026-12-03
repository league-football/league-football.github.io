-- Run every two minutes; kick() makes no HTTP request if the queue is empty.
select cron.schedule('league-push-v46','*/2 * * * *','select league_push.kick()');
