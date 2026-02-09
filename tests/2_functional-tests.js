const chaiHttp = require('chai-http');
const chai = require('chai');
const assert = chai.assert;
const server = require('../server');

chai.use(chaiHttp);

suite('Functional Tests', function() {

  const board = 'functional-test-board';
  let threadId;
  let replyId;

  test('Creating a new thread: POST request to /api/threads/{board}', function(done) {
    chai
      .request(server)
      .post('/api/threads/' + board)
      .redirects(0)
      .type('form')
      .send({ text: 'Test thread', delete_password: 'pass' })
      .end(function(err, res) {
        assert.equal(res.status, 302);
        assert.equal(res.header.location, '/b/' + board + '/');
        done();
      });
  });

  test('Viewing the 10 most recent threads with 3 replies each: GET /api/threads/{board}', function(done) {
    chai
      .request(server)
      .get('/api/threads/' + board)
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.isArray(res.body);
        assert.isAtMost(res.body.length, 10);
        assert.property(res.body[0], '_id');
        assert.property(res.body[0], 'text');
        assert.notProperty(res.body[0], 'delete_password');
        assert.notProperty(res.body[0], 'reported');
        assert.property(res.body[0], 'replies');
        assert.isArray(res.body[0].replies);
        assert.isAtMost(res.body[0].replies.length, 3);
        threadId = res.body[0]._id;
        done();
      });
  });

  test('Deleting a thread with the incorrect password: DELETE /api/threads/{board}', function(done) {
    chai
      .request(server)
      .delete('/api/threads/' + board)
      .type('form')
      .send({ thread_id: threadId, delete_password: 'wrong' })
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.equal(res.text, 'incorrect password');
        done();
      });
  });

  test('Deleting a thread with the correct password: DELETE /api/threads/{board}', function(done) {
    chai
      .request(server)
      .post('/api/threads/' + board)
      .redirects(0)
      .type('form')
      .send({ text: 'Thread to delete', delete_password: 'delete-me' })
      .end(function(err, res) {
        assert.equal(res.status, 302);
        chai
          .request(server)
          .get('/api/threads/' + board)
          .end(function(err2, res2) {
            assert.equal(res2.status, 200);
            assert.isArray(res2.body);
            const created = res2.body.find(t => t.text === 'Thread to delete');
            assert.isOk(created);

            chai
              .request(server)
              .delete('/api/threads/' + board)
              .type('form')
              .send({ thread_id: created._id, delete_password: 'delete-me' })
              .end(function(err3, res3) {
                assert.equal(res3.status, 200);
                assert.equal(res3.text, 'success');
                done();
              });
          });
      });
  });

  test('Reporting a thread: PUT /api/threads/{board}', function(done) {
    chai
      .request(server)
      .put('/api/threads/' + board)
      .type('form')
      .send({ thread_id: threadId })
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.equal(res.text, 'reported');
        done();
      });
  });

  test('Creating a new reply: POST /api/replies/{board}', function(done) {
    chai
      .request(server)
      .post('/api/replies/' + board)
      .redirects(0)
      .type('form')
      .send({ thread_id: threadId, text: 'Test reply', delete_password: 'replypass' })
      .end(function(err, res) {
        assert.equal(res.status, 302);
        assert.equal(res.header.location, '/b/' + board + '/' + threadId);
        done();
      });
  });

  test('Viewing a single thread with all replies: GET /api/replies/{board}', function(done) {
    chai
      .request(server)
      .get('/api/replies/' + board)
      .query({ thread_id: threadId })
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.property(res.body, '_id');
        assert.property(res.body, 'text');
        assert.property(res.body, 'created_on');
        assert.property(res.body, 'bumped_on');
        assert.property(res.body, 'replies');
        assert.isArray(res.body.replies);
        assert.notProperty(res.body, 'delete_password');
        assert.notProperty(res.body, 'reported');
        assert.isAtLeast(res.body.replies.length, 1);
        assert.property(res.body.replies[0], '_id');
        assert.property(res.body.replies[0], 'text');
        assert.property(res.body.replies[0], 'created_on');
        assert.notProperty(res.body.replies[0], 'delete_password');
        assert.notProperty(res.body.replies[0], 'reported');
        replyId = res.body.replies[0]._id;
        done();
      });
  });

  test('Deleting a reply with the incorrect password: DELETE /api/replies/{board}', function(done) {
    chai
      .request(server)
      .delete('/api/replies/' + board)
      .type('form')
      .send({ thread_id: threadId, reply_id: replyId, delete_password: 'wrong' })
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.equal(res.text, 'incorrect password');
        done();
      });
  });

  test('Deleting a reply with the correct password: DELETE /api/replies/{board}', function(done) {
    chai
      .request(server)
      .delete('/api/replies/' + board)
      .type('form')
      .send({ thread_id: threadId, reply_id: replyId, delete_password: 'replypass' })
      .end(function(err, res) {
        assert.equal(res.status, 200);
        assert.equal(res.text, 'success');

        chai
          .request(server)
          .get('/api/replies/' + board)
          .query({ thread_id: threadId })
          .end(function(err2, res2) {
            assert.equal(res2.status, 200);
            const deleted = res2.body.replies.find(r => String(r._id) === String(replyId));
            assert.isOk(deleted);
            assert.equal(deleted.text, '[deleted]');
            done();
          });
      });
  });

  test('Reporting a reply: PUT /api/replies/{board}', function(done) {
    chai
      .request(server)
      .post('/api/replies/' + board)
      .redirects(0)
      .type('form')
      .send({ thread_id: threadId, text: 'Reply to report', delete_password: 'r2pass' })
      .end(function(err, res) {
        assert.equal(res.status, 302);

        chai
          .request(server)
          .get('/api/replies/' + board)
          .query({ thread_id: threadId })
          .end(function(err2, res2) {
            assert.equal(res2.status, 200);
            const newReply = res2.body.replies.find(r => r.text === 'Reply to report');
            assert.isOk(newReply);

            chai
              .request(server)
              .put('/api/replies/' + board)
              .type('form')
              .send({ thread_id: threadId, reply_id: newReply._id })
              .end(function(err3, res3) {
                assert.equal(res3.status, 200);
                assert.equal(res3.text, 'reported');
                done();
              });
          });
      });
  });

});
