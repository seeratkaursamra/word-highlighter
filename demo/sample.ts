function loadUser(userId: string) {
	const user = findUser(userId);
	if (!user) {
		log(`missing user ${userId}`);
		return undefined;
	}

	notify(user, userId);
	return user;
}

function notify(user: { id: string; name: string }, userId: string) {
	log(`notifying ${user.name} (${userId})`);
	queue.push(user);
}

const queue: Array<{ id: string; name: string }> = [];
const USER = 'admin';

function findUser(userId: string) {
	return { id: userId, name: USER };
}

function log(message: string) {
	console.log(message);
}
