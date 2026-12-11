Add-Type -AssemblyName System.Speech
$lines=@('Finding a fragrance should not feel like guesswork.','Scentrix helps you discover scents around what you actually enjoy.','Browse popular picks, or explore fragrance families.','Want a more personal match? Rate each fragrance from one to ten.','The quiz starts with eight questions, and can adapt with follow-ups when more clarity is needed.','Your answers shape a taste profile, and personalized recommendations.','Scentrix uses popularity, graph-based matching, and feature-based matching, depending on the signals available.','Rate what you see to refine the next set of picks.','Explore top, middle, and base notes, before you decide.','No account needed. Discover with Scentrix.')
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('Microsoft Zira Desktop')
$s.Rate=-1
$s.Volume=100
$dir='C:\Users\KIIT\Documents\projects\Scentrix\video-production\composition\assets\audio'
for($i=0;$i -lt $lines.Count;$i++){ $n='{0:D2}' -f ($i+1); $full=$dir+"\vo-$n.wav"; $s.SetOutputToWaveFile($full); $s.Speak($lines[$i]); $s.SetOutputToNull() }
'ALL_DONE' | Out-File 'C:\Users\KIIT\Documents\projects\Scentrix\video-production\qa\sapi-done.txt'
