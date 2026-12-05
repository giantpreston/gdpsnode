const { commonSecret } = require('../../middleware/secrets');
const db = require('../../database');
const utils = require('../../utils');

module.exports = {
    method: 'post',
    path: '/getGJUserInfo20.php',
    middleware: [commonSecret],
    handler: (req, res) => {
        const targetAccountID = parseInt(utils.number(req.body?.targetAccountID), 10);
        const accountID = parseInt(utils.number(req.body?.accountID), 10);
        const gjp2 = utils.remove(req.body?.gjp2 || '');

        // sanity checks
        if (!targetAccountID) return res.send('-1');

        // db checks
        const targetProfile = db.prepare('SELECT * FROM profiles WHERE accountID = ?').get(targetAccountID);
        const targetAccount = db.prepare('SELECT * FROM accounts WHERE accountID = ?').get(targetAccountID);

        if (!targetProfile || !targetAccount) return res.send('-1');
        if (targetAccount.isDisabled === 1) return res.send('-1');

        const leaderboardBanned = targetAccount.leaderboardBan === 1;

        // check block status
        if (accountID) {
            const isBlocked = db.prepare('SELECT ID FROM blocks WHERE (person1 = ? AND person2 = ?) OR (person2 = ? AND person1 = ?)').get(targetAccountID, accountID, targetAccountID, accountID);
            if (isBlocked) return res.send('-1');

            const account = db.prepare('SELECT * FROM accounts WHERE accountID = ?').get(accountID);
            if (!account || account.gjp2 !== gjp2) return res.send('-1');
        }
        const accSettings = db.prepare('SELECT youtubeurl, twitter, twitch, discord, instagram, tiktok, custom, frS, mS, cS, gF, gO FROM profiles WHERE accountID = ?').get(targetAccountID);
        const followers = db.prepare('SELECT COUNT(*) AS count FROM follows WHERE person2 = ?').get(targetAccountID);

        const higherStarCount = db.prepare('SELECT COUNT(*) as count FROM profiles WHERE stars > ? AND accountID IN (SELECT accountID FROM accounts WHERE isDisabled = 0 AND leaderboardBan = 0)').get(targetProfile.stars);
        let rank = leaderboardBanned ? 0 : (higherStarCount.count + 1);

        let appendix = '';
        let friendstate = 0;
        const followersField = followers.count > 0 ? `:67:${followers.count}` : '';
        let followingField = '';
        let isFollowingField = '';

        if (accountID) {
            const isFollowing = db.prepare('SELECT 1 FROM follows WHERE person1 = ? AND person2 = ?').get(accountID, targetAccountID);
            isFollowingField = `:69:${isFollowing ? 1 : 0}`;
        }

        if (accountID && accountID === targetAccountID) {
            const following = db.prepare('SELECT COUNT(*) AS count FROM follows WHERE person1 = ?').get(targetAccountID);
            if (following.count > 0) followingField = `:68:${following.count}`;
            const friendRequestCount = db.prepare('SELECT COUNT(*) as count FROM friendreqs WHERE toAccountID = ? AND ignored = 0').get(targetAccountID);
            const unreadThreadMessageCount = db.prepare(`
                SELECT COUNT(*) AS count
                FROM thread_messages tm
                JOIN thread_members m ON m.threadID = tm.threadID
                JOIN threads t ON t.threadID = m.threadID
                WHERE m.accountID = ?
                    AND m.hidden = 0
                    AND m.muted = 0
                    AND (m.status = 1 OR (t.isDM = 1 AND m.status = 0) OR (t.isDM = 0 AND m.status = 2))
                    AND tm.messageID > MAX(m.lastReadMessageID, m.clearedBeforeID)
                    AND tm.accountID != m.accountID
                    AND (m.status != 2 OR tm.messageID <= m.removedAtMessageID)
            `).get(targetAccountID);
            const unreadLegacyMessageCount = db.prepare('SELECT COUNT(*) AS count FROM messages WHERE toAccountID = ? AND isNew = 1').get(targetAccountID);
            const newFriendshipCount = db.prepare('SELECT COUNT(*) as count FROM friendships WHERE (person1 = ? AND isNew2 = 1) OR (person2 = ? AND isNew1 = 1)').get(targetAccountID, targetAccountID);
            const unreadNotificationCount = db.prepare('SELECT COUNT(*) as count FROM notifications WHERE toAccountID = ? AND isNew = 1').get(targetAccountID);

            appendix = `:38:${unreadThreadMessageCount.count + unreadLegacyMessageCount.count}:39:${friendRequestCount.count}:40:${newFriendshipCount.count}:65:${unreadNotificationCount.count}`;
        } else if (accountID) {
            const incomingRequest = db.prepare('SELECT ID, comment, uploadDate FROM friendreqs WHERE accountID = ? AND toAccountID = ? AND ignored = 0').get(targetAccountID, accountID);
            if (incomingRequest) {
                friendstate = 3;
                appendix = `:32:${incomingRequest.ID}:35:${incomingRequest.comment}:37:${utils.getRelative(incomingRequest.uploadDate)}`;
            } else {
                const outgoingRequest = db.prepare('SELECT COUNT(*) as count FROM friendreqs WHERE toAccountID = ? AND accountID = ?').get(targetAccountID, accountID);
                if (outgoingRequest.count > 0) {
                    friendstate = 4;
                } else {
                    const areFriends = db.prepare('SELECT COUNT(*) as count FROM friendships WHERE (person1 = ? AND person2 = ?) OR (person2 = ? AND person1 = ?)').get(accountID, targetAccountID, accountID, targetAccountID);
                    if (areFriends.count > 0) {
                        friendstate = 1;
                    }
                }
            }
        }
        const response = `1:${targetProfile.userName}:2:${targetAccountID + 1}:13:${targetProfile.coins}:17:${targetProfile.userCoins}:10:${targetProfile.color1}:11:${targetProfile.color2}:51:${targetProfile.color3}:3:${targetProfile.stars}:46:${targetProfile.diamonds}:52:${targetProfile.moons}:4:${targetProfile.demons}:8:${Math.round(targetProfile.creatorPoints)}:18:${accSettings.mS}:19:${accSettings.frS}:50:${accSettings.cS}:20:${accSettings.youtubeurl}:21:${targetProfile.accIcon}:22:${targetProfile.accShip}:23:${targetProfile.accBall}:24:${targetProfile.accBird}:25:${targetProfile.accDart}:26:${targetProfile.accRobot}:28:${targetProfile.accGlow}:43:${targetProfile.accSpider}:48:${targetProfile.accExplosion}:53:${targetProfile.accSwing}:54:${targetProfile.accJetpack}:30:${rank}:16:${targetAccountID}:31:${friendstate}:44:${accSettings.twitter}:45:${accSettings.twitch}:49:${targetProfile.modLevel}:55:${targetProfile.dinfo}:56:${targetProfile.sinfo}:57:${targetProfile.pinfo}:58:${accSettings.discord}:59:${accSettings.instagram}:60:${accSettings.tiktok}:61:${accSettings.custom}:62:${accSettings.gF}:63:${accSettings.gO}${followersField}${followingField}${isFollowingField}${appendix}:29:1`;

        return res.send(response);
    }
};

// woo!!