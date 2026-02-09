'use strict';

const { MongoClient, ObjectId } = require('mongodb');

let _client;

async function getDb() {
  const uri = process.env.DB;
  if (!uri) {
    throw new Error('Missing process.env.DB');
  }

  if (_client && _client.isConnected()) {
    return _client.db();
  }

  try {
    console.log('[MongoDB] Connecting to:', uri);
    _client = await MongoClient.connect(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('[MongoDB] Connected successfully');
    return _client.db();
  } catch (e) {
    console.error('[MongoDB] Connection failed:', e.message);
    throw e;
  }
}

function toObjectId(id) {
  try {
    return new ObjectId(id);
  } catch (e) {
    return null;
  }
}

 function stripReplySensitive(reply) {
   return {
     _id: reply._id,
     text: reply.text,
     created_on: reply.created_on
   };
 }

 function stripThreadSensitive(thread, repliesLimit) {
   const replies = Array.isArray(thread.replies) ? thread.replies : [];
   const sortedReplies = replies
     .slice()
     .sort((a, b) => new Date(b.created_on) - new Date(a.created_on));
 
   const limited = typeof repliesLimit === 'number'
     ? sortedReplies.slice(0, repliesLimit)
     : sortedReplies;
 
   return {
     _id: thread._id,
     text: thread.text,
     created_on: thread.created_on,
     bumped_on: thread.bumped_on,
     replies: limited.map(stripReplySensitive),
     replycount: replies.length
   };
 }

module.exports = function (app) {

  app.route('/api/threads/:board')
    .get(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const threads = await db
          .collection('threads')
          .find({ board })
          .sort({ bumped_on: -1 })
          .limit(10)
          .toArray();
 
        res.json(threads.map(t => stripThreadSensitive(t, 3)));
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .post(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const { text, delete_password } = req.body;
 
        const now = new Date();
        const doc = {
          board,
          text,
          delete_password,
          created_on: now,
          bumped_on: now,
          reported: false,
          replies: []
        };
 
        await db.collection('threads').insertOne(doc);
        res.redirect('/b/' + board + '/');
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .put(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const threadId = req.body.thread_id || req.body.report_id;
        const _id = toObjectId(threadId);
        if (!_id) return res.type('text').send('reported');
 
        await db.collection('threads').updateOne({ _id, board }, { $set: { reported: true } });
        res.type('text').send('reported');
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .delete(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const { thread_id, delete_password } = req.body;
        const _id = toObjectId(thread_id);
        if (!_id) return res.type('text').send('incorrect password');
 
        const thread = await db.collection('threads').findOne({ _id, board });
        if (!thread || thread.delete_password !== delete_password) {
          return res.type('text').send('incorrect password');
        }
 
        await db.collection('threads').deleteOne({ _id, board });
        res.type('text').send('success');
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    });

  app.route('/api/replies/:board')
    .get(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const _id = toObjectId(req.query.thread_id);
        if (!_id) return res.status(404).type('text').send('Not Found');
 
        const thread = await db.collection('threads').findOne({ _id, board });
        if (!thread) return res.status(404).type('text').send('Not Found');
 
        res.json(stripThreadSensitive(thread));
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .post(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const { thread_id, text, delete_password } = req.body;
        const _id = toObjectId(thread_id);
        if (!_id) return res.status(404).type('text').send('Not Found');
 
        const now = new Date();
        const reply = {
          _id: new ObjectId(),
          text,
          created_on: now,
          delete_password,
          reported: false
        };
 
        const result = await db.collection('threads').findOneAndUpdate(
          { _id, board },
          { $push: { replies: reply }, $set: { bumped_on: now } },
          { returnOriginal: false }
        );
 
        if (!result.value) return res.status(404).type('text').send('Not Found');
        res.redirect('/b/' + board + '/' + thread_id);
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .put(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const { thread_id, reply_id } = req.body;
        const _id = toObjectId(thread_id);
        const rid = toObjectId(reply_id);
        if (!_id || !rid) return res.type('text').send('reported');
 
        await db.collection('threads').updateOne(
          { _id, board, 'replies._id': rid },
          { $set: { 'replies.$.reported': true } }
        );
 
        res.type('text').send('reported');
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    })
    .delete(async function (req, res) {
      try {
        const db = await getDb();
        const board = req.params.board;
        const { thread_id, reply_id, delete_password } = req.body;
        const _id = toObjectId(thread_id);
        const rid = toObjectId(reply_id);
        if (!_id || !rid) return res.type('text').send('incorrect password');
 
        const thread = await db.collection('threads').findOne(
          { _id, board, 'replies._id': rid },
          { projection: { 'replies.$': 1 } }
        );
 
        const reply = thread && thread.replies && thread.replies[0];
        if (!reply || reply.delete_password !== delete_password) {
          return res.type('text').send('incorrect password');
        }
 
        await db.collection('threads').updateOne(
          { _id, board, 'replies._id': rid },
          { $set: { 'replies.$.text': '[deleted]' } }
        );
 
        res.type('text').send('success');
      } catch (e) {
        res.status(500).type('text').send('Server error');
      }
    });

};
