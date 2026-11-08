// The agent prompts' shared text, copied from the prototype (app/lantern/lantern.html) exactly: the line numbers are its.
// Do not reword; a change here changes what Flutter says.

/** L846: the learner's own words for their method; no technique named unless they wrote it */
export const OWN_WORDS = 'Use the learner\'s own words for their method. Never name a technique, pattern or algorithm (for example sliding window, two pointers, hash map, dynamic programming, binary search, induction) unless the learner has already written that name on the board; describe only what they did, in their terms.'

/** L707: the figure format every picture-making prompt ends with */
export const FIGFMT = 'FIG = {"w":<=260,"h":<=170,"els":[...],"caption":"few words"}; els from {"t":"line","x1":0,"y1":0,"x2":9,"y2":9,"dash":false} {"t":"arrow",x1,y1,x2,y2} {"t":"circle","cx","cy","r"} {"t":"ellipse","cx","cy","rx","ry"} {"t":"dot","cx","cy"} {"t":"rect","x","y","w","h","hl":false} {"t":"path","d":"M0 0 C ..."} {"t":"text","x","y","s":"label","anchor":"middle","italic":false,"mono":false}. All inside w×h. A spare ink sketch: thin lines, few labels, correct numbers. LAYOUT RULES: draw at most 6 short labels (1–3 words each), each in clear space at least 10px from every line, shape and other label; never write a label across a line or a shape; put equations, steps and explanations in the caption, not inside the figure; align labels left or centred, one per line, 15px apart; keep a 10px margin inside w×h.'

/** L848: a drawing the learner asks for gives them the structure, not the result */
export const DRAW_ASKED = 'Draw the structure they asked for (the cases, branches, objects, labels they named). Every number, probability, count, total, winner or conclusion in the picture must already be written on the board above; where the drawing has a slot for one they have not written, put "?" there for them to fill. The caption says what is drawn, never a result or which option wins.'

/** L849: the Visualizer's rules for a picture of an idea */
export const DRAW_RULES = OWN_WORDS+' Draw the MECHANISM of the idea so it feels obvious: a geometric or physical view (a symmetry, a flow, a table filling up, pointers moving, an invariant, a balance), run on the learner\'s own example. Not a flowchart, not a list of steps, not a picture of notes. Only what they have stated; never the answer or a next step they have not written. Numbers must come from the board.'
