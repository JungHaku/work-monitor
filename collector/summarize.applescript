-- The Summarize Today app. install-mac.sh builds it.
-- Opening it, or pressing "Summarize today" on the webapp, runs summarize.mjs.
-- "Open yours" on the webapp runs show-details.mjs.

on run
	summarize("")
end run

on open location link
	if link starts with "work-monitor://details" then
		try
			runScript("show-details", "")
		on error problem
			showProblem("Your details didn't open", problem)
		end try
	else
		summarize(quoted form of link)
	end if
end open location

on summarize(link)
	display notification "Claude is writing today's summary." with title "Summarize Today"
	try
		runScript("summarize", link)
		display notification "It's on your page." with title "Summary saved"
	on error problem
		showProblem("Today wasn't summarized", problem)
	end try
end summarize

on runScript(script_name, argument)
	set runner to quoted form of (POSIX path of (path to home folder) & "Library/Application Support/work-monitor/run.sh")
	do shell script "/bin/sh " & runner & " " & script_name & " " & argument & " 2>&1"
end runScript

on showProblem(heading, problem)
	activate
	display alert heading message problem
end showProblem
