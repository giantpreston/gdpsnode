const { modSecret } = require('../../middleware/secrets');
const db = require('../../database');
const utils = require('../../utils');

const toInteger = value => {
    if (typeof value !== 'string' && typeof value !== 'number') return NaN;
    const stringValue = String(value).trim();
    if (!/^\d+$/.test(stringValue)) return NaN;
    const numberValue = Number(stringValue);
    return Number.isSafeInteger(numberValue) ? numberValue : NaN;
};

module.exports = {
    method: 'post',
    path: '/adminDeleteUserComments.php',
    middleware: [modSecret],
    handler: (req, res) => {
        const body = req.body || {};
        const accountID = toInteger(body.accountID);
        const gjp2 = utils.remove(body.gjp2 || '');
        const targetAccountID = toInteger(body.targetAccountID);
        const scope = toInteger(body.scope ?? -1);
        const reason = body.reason == null
            ? ''
            : typeof body.reason === 'string' ? utils.remove(body.reason) : null;
        const categoriesInput = body.categories == null ? '' : body.categories;

        if (!Number.isSafeInteger(accountID) || accountID <= 0 ||
            !Number.isSafeInteger(targetAccountID) || targetAccountID <= 0 ||
            ![0, 1].includes(scope) || gjp2.length !== 40 ||
            reason === null || (reason !== '' && !/^[A-Za-z0-9_-]*={0,2}$/.test(reason)) ||
            typeof categoriesInput !== 'string') return res.send('-1');
        const categories = utils.numbercolon(categoriesInput);
        if (categories !== categoriesInput ||
            (categories !== '' && categories.split(',').some(category => !['0', '1', '2', '3', '5'].includes(category)))) {
            return res.send('-1');
        }

        const account = db.prepare('SELECT gjp2, isDisabled FROM accounts WHERE accountID = ?').get(accountID);
        const profile = db.prepare('SELECT modLevel FROM profiles WHERE accountID = ?').get(accountID);
        const target = db.prepare('SELECT accountID FROM accounts WHERE accountID = ?').get(targetAccountID);
        if (!account || !profile || !target || account.gjp2 !== gjp2 || account.isDisabled === 1 || profile.modLevel !== 2) {
            return res.send('-1');
        }

        try {
            const deletedCount = db.transaction(() => {
                if (scope === 0) {
                    db.prepare(`
                        DELETE FROM content_increments
                        WHERE contentType = 'likes_comments'
                            AND contentID IN (SELECT commentID FROM comments WHERE accountID = ?)
                    `).run(targetAccountID);
                    const comments = db.prepare('DELETE FROM comments WHERE accountID = ?').run(targetAccountID);
                    const editorPackComments = db.prepare('DELETE FROM editorpackcomments WHERE accountID = ?').run(targetAccountID);
                    return comments.changes + editorPackComments.changes;
                }

                db.prepare(`
                    DELETE FROM content_increments
                    WHERE contentType = 'likes_acccomments'
                        AND contentID IN (SELECT commentID FROM acccomments WHERE accountID = ?)
                `).run(targetAccountID);
                return db.prepare('DELETE FROM acccomments WHERE accountID = ?').run(targetAccountID).changes;
            })();

            return res.send(String(deletedCount));
        } catch (err) {
            console.error('\x1b[1;31m✗ Failed to delete user comments:\x1b[0m', err);
            return res.send('-1');
        }
    }
};
