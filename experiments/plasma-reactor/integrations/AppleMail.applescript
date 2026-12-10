-- Select this script as the action of a Mail rule matching your work mail.
using terms from application "Mail"
    on perform mail action with messages matchedMessages for rule matchedRule
        repeat with eachMessage in matchedMessages
            set localID to (id of eachMessage) as integer
            if not my publishArrival(localID) then exit repeat
        end repeat
    end perform mail action with messages
end using terms from

on publishArrival(localID)
    set payload to "{\"type\":\"work.message\",\"source\":\"Apple Mail\",\"id\":\"mail-" & (localID as integer) & "\"}"
    try
        do shell script "/usr/bin/curl --noproxy '*' --silent --show-error --fail --max-time 1 --header 'Content-Type: application/json' --data-binary " & quoted form of payload & " http://127.0.0.1:8765/v1/events"
        return true
    on error
        -- The local visualizer can be closed while Mail continues running.
        return false
    end try
end publishArrival
