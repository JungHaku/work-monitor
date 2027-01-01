-- The Summarize Today app. install-mac.sh builds it.
-- Opening it, or pressing "Summarize today" on the webapp, runs summarize.mjs.

on run
	summarize("")
end run

on open location link
	summarize(quoted form of link)
end open location

on summarize(link)
	set runner to quoted form of (POSIX path of (path to home folder) & "Library/Application Support/work-monitor/summarize.sh")
	display notification "Claude is writing today's summary." with title "Summarize Today"
	try
		do shell script "/bin/sh " & runner & " " & link & " 2>&1"
		display notification "It's on your page." with title "Summary saved"
	on error problem
		activate
		display alert "Today wasn't summarized" message problem
	end try
end summarize
