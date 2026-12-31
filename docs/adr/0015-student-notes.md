# 0015 Student notes

The knowledge base says what is official. Students also want to know what a hostel block is like, whether a chapter is worth the time and what a taxi costs. They tell each other that on their forum, so we read those threads. The first version searched raw posts and comments from a separate JavaScript service, and mostly found jokes, questions without answers and half a conversation.

## Decided

- A model reads each whole thread once and writes down what would help another student (`lib/student-notes/read.ts`). Search looks at those notes, never at posts. Most threads give none.
- A note stands on its own. It keeps the reason, the numbers, how many people agreed and disagreed, the month, the campus and a link to the thread.
- Each note is stored with the question a student would type to find it, and both are embedded together, so an everyday question lands close to it.
- Notes are found by meaning only. No code reads the words of a question, and no score decides what is good enough. The thirty nearest go to the chat model, which judges what helps. On 45 questions, twelve held half of the notes that answer and thirty held four in five. A second model that picked twelve out of forty found fewer and took a second longer.
- If the notes cannot be read, the lookup says so and the official facts still arrive.
- They have their own tables and their own tool, `studentExperience`. They never mix with official facts, and the assistant passes them on as what students say.
- Usernames are never read from the database. Names of accounts, emails, phone and registration numbers and links are removed before a model sees a thread, and once more from what it writes. The model leaves out named people, accusations against one club or shop, medical advice, and any way to cheat or get around a rule.
- Comments are saved and read in the order of the page, each reply under the comment it answers. Sorted by votes, four in ten replies stood under someone else’s comment, so who agreed with what was partly wrong.
- A thread is read again when its text, its comments, our instructions or a model change. New votes alone do not count.
- Each thread is saved in one transaction, so a run that stops carries on where it was. Writers often collide while the vector index splits, so a collision is tried again.
- When an answer rests on old or few notes, the chat model may end it with a small card that asks a signed-in student whether it is still true. The model decides when, and writes the claim. It is a part of the answer, so it adds no wait.
- An answer to that card waits in `student_tips` until an admin passes it on or drops it in `/mgmt/tips`, because one person could otherwise tell everyone something false. Passing it on reads it like a forum thread, under the same rules, and removes who said it. Dropping it, or deleting the account before that, deletes it.
- The app never contacts the forum. `services/deep-search` saves threads and only runs when someone starts it.
- The saved threads have no embeddings and no lowest score. Only notes are searched, and the model decides what a quiet thread is worth.
